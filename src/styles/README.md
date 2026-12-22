# Looks

Each folder here is one look for the booking demo. All three are takes on the same layout,
the one the client picked: a single calm card holding the service, a month calendar and the
times, and an admin console with a sidebar and settings as rows. `panel` is the plain
original; `onecard` and `studio` started as copies of it.

A look exports two components from `index.tsx` and owns nothing else: all the logic lives in
`src/store`, `src/engine` and `src/admin`.

```ts
export function Booking(): JSX.Element;                     // the customer page
export function Admin(props: { depth: Depth }): JSX.Element; // the admin console
```

## Boundaries

- Edit only files inside your own folder. Add a plain CSS file, imported from `index.tsx`.
- No new dependencies, and never run `npm ci` or `npm install`: `node_modules` is shared
  with the main checkout and is already complete. Available: `lucide-react`, and these fonts,
  each imported as `@fontsource-variable/<name>`: `inter`, `geist`, `dm-sans`, `manrope`,
  `instrument-sans`, `schibsted-grotesk`, `hanken-grotesk`, `familjen-grotesk`, `figtree`,
  `onest`, `red-hat-display`, `bricolage-grotesque`, `fraunces`, `newsreader`,
  `jetbrains-mono`; plus `@fontsource/instrument-serif`.
- Scope every CSS rule under one root class (`.st-<id>`). No global or element-only selectors.
- The look sits inside a scrolling container between about 360px and 1400px wide (the
  calendar side panel can take 340px of the screen). Respond to the container width with
  container queries, not to the viewport. Paint your own background and fill the height.
  Use `position: sticky`, never `position: fixed`.
- No violet or lavender.

## Customer page

```ts
const flow = useStore((s) => s.flow); // { serviceId, date, slotStart, tiersShown, step }
const { pickService, pickDate, pickSlot, showMoreTimes, goStep, confirm, resetFlow } = useStore.getState();
```

- `pickService(id)` also moves to step `'time'`. Steps: `'service' | 'time' | 'details' | 'done'`.
- `confirm({ name, phone, email, note })` returns an error string or `null`, and moves to
  `'done'` on success.
- Services to show: `useStore((s) => s.services).filter((s) => s.active)`, in store order.
- **A service row** follows the page he uses today, so he recognises it. Top to bottom:
  1. the name, bold, with his emojis as typed;
  2. the description;
  3. the examples, one per line, each starting with 💎. Show the first two and end the
     second with "…" when there are more;
  4. the length (`fmtDuration`) as a small outlined badge with a clock icon (`Clock` from
     `lucide-react`).
  Rows are separated by a hairline, not boxed one by one. Wherever the chosen service is
  summarised (beside the calendar, or an opened row), show the description and every example.
- Times: `useAvailability(flow.serviceId, flow.date)` returns
  `{ status, slots: [{ start, end, tier, side }] }` in minutes from midnight (`fmtTime`).
  - `'open-day'`: show every slot (all tier 0). These are back-to-back times, so their
    minutes follow the service length (10:00, 10:40, 11:20), not the half hour.
  - `'anchored'`: show only slots with `tier <= flow.tiersShown`. If any slot has a higher
    tier, show a "Show more times" button calling `showMoreTimes()`. Once nothing is hidden,
    show a small contact card from `settings.contact` (`method` text/call/instagram, `phone`,
    `instagram`), such as "None of these work? Text J at ...".
  - `'closed'`, or no slots: "No times this day" and the same contact card.
- Bookable days: `useOpenDates(flow.serviceId, isoDates)` returns a `Set` of ISO dates;
  disable the rest. Date helpers in `src/engine/time.ts`: `toISO`, `fromISO`, `addDays`,
  `weekdayOf`, `fmtDate`.
- Confirmation: service, date, time, a line that it was added to J's Google Calendar, and
  "Book another" calling `resetFlow()`.

## Admin console

`depth` is `'simple' | 'standard' | 'advanced'`; test with `depthAtLeast(depth, 'standard')`.

- **Services:** each service is edited in place with `saveService(service)`. At every depth:
  name, length in minutes, on/off, the description (a textarea) and the examples (a
  textarea, one example per line, saved as `examples: string[]` with blank lines dropped; say
  beside it that each line gets a 💎 on the booking page). Keep the raw textarea text in
  local state: re-deriving it from the saved array on every keystroke swallows the newline
  he just typed. Beside or under the editor, show a live preview of the row exactly as
  customers see it, using the same row component as the customer page. Standard and up =
  also add a service and `removeService(id)`.
- **Hours:** `settings.hours[0..6]` (0 = Sunday), each `{ closed, open, close }` in minutes.
  Write with `setSetting('hours.3.open', minutes)`. Simple = one open/close pair applied to
  all seven days, plus a closed toggle per day. Standard and up = times per day. Use
  `toTimeInput` / `fromTimeInput` with `<input type="time">`.
- **Scheduling:** render `SECTIONS` from `src/admin/schema.ts` generically. Per section,
  `visibleFields(section, depth, settings)`; skip a section with none. Read with
  `getPath(settings, field.path)`, write with `setSetting(field.path, value)`. Kinds: `toggle`,
  `select` (option values can be numbers: write back the option's own value, not the
  string), `time` (minutes), `number` (with `unit`, `min`, `max`, `step`), `text`. Show
  `field.help` as small text.
- **Bookings:** upcoming bookings sorted by date and start, with service, customer and time;
  `cancelBooking(id)`. Standard and up = a move control (date and time inputs) calling
  `moveBooking(id, date, startMinutes)`, which returns an error string or `null`.
- **Google Calendar:** a card saying it is connected (demo). Standard and up = toggles for
  `google.blockPersonal` and `google.writeBookings`.

## Looking at it

URL parameters preset the state: `?reset&style=<id>&view=admin&depth=advanced&calendar=0&service=two&date=%2B1&step=details`
(`date=+N` means N days from today).

```bash
npx vite --host 0.0.0.0 --port <port> --strictPort &
"$CHROME_PATH" --headless=new --disable-gpu --hide-scrollbars --window-size=1280,900 \
  --virtual-time-budget=4000 --screenshot=/tmp/<id>-1.png "http://127.0.0.1:<port>/?reset&style=<id>&calendar=0&service=two&date=%2B1"
```
