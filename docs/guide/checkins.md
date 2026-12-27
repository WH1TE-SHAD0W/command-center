# Check-ins

Reading back what you answered in the nightly check-in. The browser only reads check-ins: they come
in through Hermes, and nothing on the page changes them (CHK-006).

## The Evening Log page

Open **Evening Log** in the top bar, or its node on the Bridge. The page shows your latest check-in:

- **The title** says which night it is: **Tonight** for the current day, **Last night** for the day
  before, and **Latest log** for anything older, with the date next to it. Your day ends at 03:00
  Europe/Dublin (PLT-014).
- **Every question with your answer**, in the order they were asked. An answer you left empty shows
  "No answer".
- **When it was submitted**, on the Europe/Dublin clock, with the stardate. A check-in sent after its
  day was over also shows the date it was sent (CHK-003).
- **Day closed**, once that day has ended.

With no check-in in the past year, the page says so. If the check-ins cannot be read, it shows a red
**Evening log unavailable** card with the reason, never an empty log.

Your answers are private: the page sits behind your login, and the browser is told not to store it.

## Not there yet

- Sending a check-in from Hermes needs its MCP tool (CHK-005, planned in #71). Until then the page
  stays empty.
- The strip of the past 30 nights, to open any of them, is planned in #144.
- The habits done that day are planned in #145.
