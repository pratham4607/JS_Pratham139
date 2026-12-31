# RouteMate: bus and train ticket booking UI
Mock data, no real ticketing. Plain HTML, CSS and JavaScript, no build step.

Run: open `index.html`. Test: `node test.js`. Deploy: drag the folder to Netlify, or run `vercel`.

- `js/data.js`: seeded generator (20 routes, 3–6 services each)
- `js/logic.js`: fares, refunds, duration, berth layouts, seat assignment
- `js/app.js`: screens, validation, ticket, bookings (`localStorage` key `trip:bookings`)

Assumptions: bus rates are Seater ₹1.00, Sleeper ₹1.40, AC ₹1.90 per km, with GST on AC. Each class shows one sample coach. A side-lower berth is offered as RAC. Stretch goals are not included.
