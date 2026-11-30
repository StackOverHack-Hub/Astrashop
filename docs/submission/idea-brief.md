# Astrashop Idea Brief

Astrashop helps students reserve course supplies for campus pickup and exchange useful items, services, and favors with other students. We built a working web prototype that connects the student request to the shop counter.

## Problem addressed

A student may need a specific lab record, drawing tool, or safety item before class. A stock check alone does not confirm that a unit will still be available when the student arrives. Calls, messages, and visits also leave the student unsure whether staff have set the item aside. Student offers can be hard to find across separate informal channels.

## Proposed solution

The shop catalog shows prices, available stock, confirmation times, and opening hours. A signed-in student reserves one unit and receives a six-digit pickup code. Staff match the code, set the unit aside, and mark it collected at handover. The student refreshes the pickup pass to see its current status and pays at the counter.

A separate student marketplace supports used items, services, and community favors. Members can publish offers, save listings, ask public questions, and send private messages. Both participants confirm an exchange before the buyer can publish a review. Moderators can act on reported listings.

## Intended users

Students use the catalog and marketplace. Shop staff manage pickups and shelf counts. Owners manage their catalog, staff, and activity history. Platform administrators manage shops and their access. Each role has a defined set of actions.

## What makes the workflow useful

A reservation changes stock and creates the hold in one transaction. Repeated requests use the same ID, so a network retry does not take another unit. A student can hold up to three items per shop. Account-bound pickup passes and role checks protect private records. Expired holds return stock through a scheduled process.

## Prototype and evidence

The new interface is live on AWS. The public shop has 12 clearly labelled sample items. Product reference photos are labelled, and their sources are listed in the app. The video uses the live site for public browsing and clearly labelled local demo accounts for complete authenticated workflows.

Twelve feature workflow groups, ten browser regression groups, and 42 accessibility scans passed. These checks establish prototype behavior. A supervised campus pilot is needed to measure confirmation time, pickup completion, and adoption against the current method.

## Access

Live prototype: https://main.d122punxfnd0ue.amplifyapp.com/

Code repository: https://github.com/StackOverHack-Hub/Astrashop
