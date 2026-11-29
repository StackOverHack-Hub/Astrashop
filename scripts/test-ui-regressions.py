"""Check the six audit fixes against a local app with demo sign-in.

Install Playwright in a virtual environment, then run with --url and --output.
The tests intercept private race responses and do not create server records.
"""
import argparse
import json
import time
from pathlib import Path

from playwright.sync_api import Error, expect, sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://127.0.0.1:5173/')
    parser.add_argument('--output', default='artifacts/ui-regressions')
    parser.add_argument('--browser-executable')
    args = parser.parse_args()
    base = args.url.rstrip('/') + '/'
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)
    results = []
    errors = []

    def check(name, action):
        try:
            evidence = action()
            results.append({'name': name, 'status': 'pass', 'evidence': evidence})
            print('PASS', name, flush=True)
        except Exception as error:
            results.append({'name': name, 'status': 'fail', 'error': str(error)})
            print('FAIL', name, str(error), flush=True)

    def go(page, route=''):
        page.goto(base + route)
        page.wait_for_load_state('networkidle')

    def select_account(page, account):
        page.get_by_label('Account', exact=True).select_option(account)

    def held_routes(page, pending):
        deadline = time.monotonic() + 5
        while not pending and time.monotonic() < deadline:
            page.wait_for_timeout(25)
        assert pending, 'The expected private request did not start'

    def deliver(route, payload):
        # Cancellation is expected after an account change. A browser may have
        # already removed the intercepted request when we release its response.
        try:
            route.fulfill(json=payload)
        except Error as error:
            if not any(text in str(error) for text in ['already handled', 'Invalid InterceptionId', 'Target closed']):
                raise

    own_pass = {
        'id': '00000000-0000-4000-8000-000000000099', 'itemId': 'item-01',
        'itemName': 'Asha private item', 'code': '918273', 'status': 'HELD',
        'createdAt': '2026-11-29T00:00:00Z', 'pickupWindow': 'Mon-Sat 10 am-6 pm',
    }
    attempt = {key: own_pass[key] for key in ['id', 'itemId', 'itemName', 'pickupWindow']}
    attempt['reservation'] = own_pass

    with sync_playwright() as playwright:
        options = {'headless': True}
        if args.browser_executable:
            options['executable_path'] = args.browser_executable
        browser = playwright.chromium.launch(**options)

        def fresh(width=390):
            context = browser.new_context(viewport={'width': width, 'height': 900})
            page = context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            return page

        def read_isolation(individual=False):
            page = fresh()
            go(page, '#marketplace')
            if individual:
                page.evaluate('(record) => localStorage.setItem("astrashop.reservations.demo-asha", JSON.stringify(record))',
                              {'version': 2, 'account': 'demo-asha', 'attempts': [attempt]})
            pending = []
            seen_accounts = []

            def intercept(route):
                token = route.request.headers.get('authorization', '')
                seen_accounts.append(token)
                if individual:
                    if route.request.url.endswith('/me/reservations'):
                        route.fulfill(json=[])
                    else:
                        pending.append(route)
                elif token == 'Bearer demo-asha':
                    pending.append(route)
                else:
                    route.fulfill(json=[])

            page.route('**/me/reservations', intercept)
            if individual:
                page.route('**/reservations/' + own_pass['id'], intercept)
            select_account(page, 'asha')
            held_routes(page, pending)
            select_account(page, 'ravi')
            page.wait_for_timeout(100)
            deliver(pending[0], own_pass if individual else [own_pass])
            page.wait_for_load_state('networkidle')
            go(page)
            expect(page.locator('.pass')).to_have_count(0)
            stored = page.evaluate('localStorage.getItem("astrashop.reservations.demo-ravi")')
            assert '918273' not in (stored or ''), 'The prior account code reached the new cache'
            assert 'Bearer demo-ravi' in seen_accounts, 'The old request blocked the new account refresh'
            page.screenshot(path=str(out / ('individual-read.png' if individual else 'account-read.png')))
            page.context.close()
            return {'newAccountRefreshed': True, 'priorCodeVisible': False}

        def write_isolation():
            page = fresh()
            go(page, '#marketplace')
            select_account(page, 'asha')
            page.wait_for_load_state('networkidle')
            go(page)
            pending = []
            page.route('**/reservations', lambda route: pending.append(route))
            page.get_by_role('button', name='Reserve', exact=True).first.click()
            held_routes(page, pending)
            page.get_by_role('banner').get_by_role('link', name='Marketplace', exact=True).click()
            select_account(page, 'ravi')
            deliver(pending[0], own_pass)
            page.unroute('**/reservations')
            page.wait_for_load_state('networkidle')
            go(page)
            expect(page.locator('.pass')).to_have_count(0)
            assert '918273' not in (page.evaluate('localStorage.getItem("astrashop.reservations.demo-ravi")') or '')
            expect(page.get_by_role('button', name='Reserve', exact=True).first).to_be_enabled()
            page.context.close()

        def legacy_cache():
            page = fresh()
            go(page, '#marketplace')
            page.evaluate('(record) => localStorage.setItem("astrashop.reservations.demo-ravi", JSON.stringify([record]))', attempt)
            page.route('**/me/reservations', lambda route: route.fulfill(json=[]))
            select_account(page, 'ravi')
            page.wait_for_load_state('networkidle')
            go(page)
            expect(page.locator('.pass')).to_have_count(0)
            assert '918273' not in (page.evaluate('localStorage.getItem("astrashop.reservations.demo-ravi")') or '')
            page.context.close()

        def counter_account_change():
            page = fresh()
            go(page, '#admin')
            pending = []
            tokens = []

            def queue(route):
                token = route.request.headers.get('authorization', '')
                tokens.append(token)
                if token == 'Bearer demo-owner':
                    pending.append(route)
                else:
                    route.fulfill(json=[])

            page.route('**/shops/campus-shop/reservations', queue)
            select_account(page, 'owner')
            held_routes(page, pending)
            select_account(page, 'staff')
            deliver(pending[0], [])
            expect(page.get_by_label('Check a pickup code')).to_be_visible()
            expect(page.get_by_role('link', name='Catalog', exact=True)).to_have_count(0)
            expect(page.get_by_text('This account can no longer open that counter.', exact=False)).to_have_count(0)
            assert 'Bearer demo-staff' in tokens
            page.context.close()

        def sign_in():
            page = fresh()
            go(page)
            page.get_by_role('button', name='Reserve', exact=True).last.click()
            control = page.get_by_label('Local demo student')
            expect(control).to_be_focused()
            box = control.bounding_box()
            header = page.locator('.site-header').bounding_box()
            assert box['y'] >= header['height'] and box['y'] + box['height'] <= 900, box
            page.get_by_role('button', name='Reserve', exact=True).last.click()
            expect(control).to_be_focused()
            page.screenshot(path=str(out / 'visible-sign-in.png'))
            control.select_option('neha')
            expect(page.get_by_role('button', name='Reserve', exact=True).last).to_be_focused()
            page.context.close()
            return box

        def invalid_links():
            page = fresh()
            for route in ['#item/campus-shop/%E0%A4%A', '#item/%E0%A4%A/item-01', '#item/missing-segment']:
                go(page, route)
                expect(page.get_by_role('heading', name='Invalid item link')).to_be_visible()
                expect(page.get_by_role('link', name='See what’s on the shelf')).to_be_visible()
            page.screenshot(path=str(out / 'invalid-link.png'))
            page.context.close()

        def outage():
            page = fresh()
            page.route('**/shops/campus-shop/items', lambda route: route.abort())
            go(page, '#item/campus-shop/item-01')
            expect(page.get_by_role('heading', name='Could not load this item')).to_be_visible()
            expect(page.get_by_role('alert')).to_contain_text('Could not reach')
            expect(page.get_by_text('This item isn’t in the shop’s catalog any more.')).to_have_count(0)
            page.screenshot(path=str(out / 'item-outage.png'))
            page.unroute('**/shops/campus-shop/items')
            page.get_by_role('button', name='Retry item').click()
            expect(page.locator('.item-title')).to_have_text('A2 drawing sheet')
            page.context.close()

        def larger_text():
            page = fresh()
            measurements = []
            for width in [320, 390, 768, 1440]:
                page.set_viewport_size({'width': width, 'height': 900})
                go(page, '#marketplace')
                for size in [100, 125, 150, 200]:
                    page.evaluate('(size) => document.documentElement.style.fontSize = `${size}%`', size)
                    page.wait_for_timeout(75)
                    layout = page.evaluate('''() => ({width: innerWidth, scroll: document.documentElement.scrollWidth,
                        font: getComputedStyle(document.documentElement).fontSize,
                        buttons: [...document.querySelectorAll('.market-subnav-bar button')].map(e => {
                            let r=e.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};
                        })})''')
                    assert layout['scroll'] == width, layout
                    buttons = layout['buttons']
                    assert len(buttons) >= 2, layout
                    for i, a in enumerate(buttons):
                        for b in buttons[i + 1:]:
                            assert (a['right'] <= b['left'] + 1 or b['right'] <= a['left'] + 1
                                    or a['bottom'] <= b['top'] + 1 or b['bottom'] <= a['top'] + 1), (a, b)
                    measurements.append({'size': size, **layout})
                    if size == 200:
                        page.screenshot(path=str(out / f'marketplace-{width}-text-200.png'))
            page.context.close()
            return measurements

        def sticky_passes():
            page = fresh(1440)
            go(page)
            measurements = []
            for size in [100, 200]:
                page.evaluate('(size) => document.documentElement.style.fontSize = `${size}%`', size)
                page.evaluate('window.scrollTo(0, 1100)')
                page.wait_for_timeout(100)
                header = page.locator('.site-header').bounding_box()
                heading = page.locator('#passes-heading').bounding_box()
                assert header['y'] + header['height'] <= 0, {'header': header, 'heading': heading}
                assert heading['y'] >= header['y'] + header['height'], {'header': header, 'heading': heading}
                measurements.append({'size': size, 'header': header, 'heading': heading})
            page.screenshot(path=str(out / 'sticky-passes.png'))
            page.context.close()
            return measurements

        check('Pickup-pass account isolation', read_isolation)
        check('Individual status response isolation', lambda: read_isolation(True))
        check('Pending reservation write isolation', write_isolation)
        check('Old unscoped cache is discarded', legacy_cache)
        check('A prior shop account cannot lock the new counter', counter_account_change)
        check('Guest sign-in is focused and visible', sign_in)
        check('Malformed item links keep the app usable', invalid_links)
        check('Item outage has an error and a working retry', outage)
        check('Marketplace controls fit at enlarged text sizes', larger_text)
        check('Sticky passes stay below the measured header', sticky_passes)
        browser.close()

    (out / 'results.json').write_text(json.dumps({'results': results, 'pageErrors': errors}, indent=2))
    if any(result['status'] == 'fail' for result in results) or errors:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
