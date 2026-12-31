const $ = s => document.querySelector(s), view = $("#view"), dialog = $("#dialog");
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = p => "₹" + (p/100).toLocaleString("en-IN",{minimumFractionDigits:2});
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const label = c => `${STATIONS[c]} (${c})`, sum = (list,k) => list.reduce((n,x) => n + x[k], 0);
const when = (date,time) => new Date(`${date}T${time}`);
const load = () => { try { return JSON.parse(localStorage.getItem("trip:bookings")) || []; } catch { return []; } };
const save = list => localStorage.setItem("trip:bookings", JSON.stringify(list));
const options = (list, first) => (first ? `<option value="">${first}</option>` : "") + list.map(v => `<option>${v}</option>`).join("");
let query, trip;

// Search
const today = new Date(), last = new Date(); last.setDate(last.getDate()+60);
Object.assign($("#date"), {min:iso(today), max:iso(last), value:iso(today)});
$("#stations").innerHTML = options(Object.keys(STATIONS).map(label));
function fillClasses(){ $("#cls").innerHTML = options($("#mode").value === "train" ? ["SL","2S","3A","2A","1A"] : ["SEATER","SLEEPER","AC"]); }
$("#mode").onchange = fillClasses; fillClasses();
$("#swap").onclick = () => { [$("#from").value, $("#to").value] = [$("#to").value, $("#from").value]; };
const code = text => Object.keys(STATIONS).find(c => [c, STATIONS[c], label(c)].some(v => v.toLowerCase() === text.trim().toLowerCase()));
$("#search").onsubmit = e => {
  e.preventDefault();
  query = {mode:$("#mode").value, from:code($("#from").value), to:code($("#to").value), date:$("#date").value, n:Number($("#count").value), cls:$("#cls").value};
  const msg = !query.from || !query.to ? "Pick both stations from the suggestions." : query.from === query.to ? "Origin and destination must differ."
    : !query.date || query.date < $("#date").min || query.date > $("#date").max ? "Choose a date between today and 60 days ahead."
    : !Number.isInteger(query.n) || query.n < 1 || query.n > 6 ? "Passengers must be 1 to 6." : "";
  $("#error").textContent = msg;
  if (!msg) results(); else view.innerHTML = "";
};

// Results
function results(){
  view.innerHTML = `<div class="filters card">
  <label>Sort by<select id="sort"><option value="depart">Departure</option><option value="duration">Duration</option><option value="price">Price</option><option value="seats">Availability</option></select></label>
  <label>Departure<select id="window"><option value="0-24">Any time</option><option value="0-6">00:00–06:00</option><option value="6-12">06:00–12:00</option><option value="12-18">12:00–18:00</option><option value="18-24">18:00–24:00</option></select></label>
  <label>Service<select id="kind"><option value="">All</option>${query.mode === "train" ? '<option value="superfast">Superfast</option><option value="train">Express</option>' : '<option value="bus">Bus</option>'}</select></label>
  <label><span>Available only</span><input type="checkbox" id="only"></label></div><div id="list"></div>`;
  view.querySelector(".filters").onchange = list; list();
}
function list(){
  const [lo,hi] = $("#window").value.split("-").map(Number), day = new Date(query.date+"T00:00").getDay(), c = query.cls;
  const key = {depart:s => s.depart, duration:s => durationMinutes(s.depart,s.arrive), price:s => farePerPassenger(s,c,{age:30}).total, seats:s => -s.classes[c].available}[$("#sort").value];
  const found = SERVICES.filter(s => s.mode === query.mode && s.from === query.from && s.to === query.to && s.runningDays.includes(day)
      && when(query.date,s.depart) > new Date() && +s.depart.slice(0,2) >= lo && +s.depart.slice(0,2) < hi
      && (!$("#kind").value || s.type === $("#kind").value) && (!$("#only").checked || s.classes[c].available >= query.n))
    .sort((a,b) => key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0);
  $("#list").innerHTML = `<h2>${found.length} service${found.length === 1 ? "" : "s"}, ${STATIONS[query.from]} to ${STATIONS[query.to]}</h2>` + (found.map(s => {
    const d = durationMinutes(s.depart,s.arrive), from = Math.min(...Object.keys(s.classes).map(k => farePerPassenger(s,k,{age:30}).total));
    return `<article class="card"><div class="row"><h3>${s.name} (${s.number})</h3><b>from ${money(from)}</b></div>
    <p><b>${s.depart}</b> to <b>${s.arrive}</b>, ${Math.floor(d/60)} h ${d%60} m. Via ${s.stops.map(x => `${STATIONS[x.code]} ${x.arrive}`)}. ${s.amenities.join(", ")}.</p>
    <div class="row"><span>${Object.entries(s.classes).map(([k,v]) => `${k}: ${v.available || "WL"}`).join(" | ")}</span>
    <button class="primary" data-id="${s.id}">Select ${c} seats, ${money(farePerPassenger(s,c,{age:30}).total)}</button></div></article>`;
  }).join("") || "<p>No services match. Try another date or clear a filter. Routes run one way, so check the direction.</p>");
  document.querySelectorAll("[data-id]").forEach(b => b.onclick = () => seatStep(SERVICES.find(s => s.id === b.dataset.id)));
}

// Seats
function seatStep(service){
  const taken = load().filter(b => b.status === "confirmed" && b.serviceId === service.id && b.date === query.date && b.class === query.cls).flatMap(b => b.passengers.map(p => p.seat));
  trip = {service, seats: seatMap(service, query.cls, query.date, taken), picked: []};
  const bays = layout(query.cls), size = bays[0].length, bus = service.mode === "bus", names = {vacant:"Vacant",booked:"Booked",rac:"RAC",ladies:"Ladies"};
  view.innerHTML = `<div class="card"><h2>${service.name}: ${query.cls} ${bus ? "seats" : "coach"}</h2>
  <div class="legend"><span class="vacant">Vacant</span><span class="booked">Booked</span><span class="rac">RAC (shared)</span><span class="wl">WL (waitlist)</span>${bus ? '<span class="ladies">Ladies</span>' : ""}<span>Blue: selected</span></div>
  ${bus ? "<p>🛞 Driver (front)</p>" : ""}<div class="coach">${bays.map((bay,i) => `<div class="bay" style="--cols:${bus ? 5 : size/2 > 3 ? 4 : 3}">${trip.seats.slice(i*size, (i+1)*size).map((s,j) =>
    `<button type="button" class="seat ${s.state} ${bus && j === 2 ? "gap" : ""}" data-seat="${s.no}" aria-pressed="false" ${s.state === "booked" ? "disabled" : ""}>${s.no} ${s.type}<small>${names[s.state]}</small></button>`).join("")}</div>`).join("")}</div>
  ${trip.seats.filter(s => s.state !== "booked").length < query.n ? '<p class="seat wl">Not enough open seats. Extra passengers will be waitlisted (WL).</p>' : ""}
  <p id="picked">Pick ${query.n}, or continue without picking to auto-assign by preference.</p><button class="primary" id="next">Continue</button></div>`;
  view.querySelectorAll("[data-seat]").forEach(b => b.onclick = () => {
    const no = +b.dataset.seat, on = trip.picked.includes(no);
    if (!on && trip.picked.length >= query.n) return;
    trip.picked = on ? trip.picked.filter(x => x !== no) : [...trip.picked, no];
    b.setAttribute("aria-pressed", !on); $("#picked").textContent = `${trip.picked.length} of ${query.n} selected`;
  });
  $("#next").onclick = () => {
    const open = trip.seats.filter(s => s.state !== "booked").length;
    if (trip.picked.length && trip.picked.length < Math.min(query.n, open)) $("#picked").textContent = `Select ${Math.min(query.n,open)} seats, or clear your selection to auto-assign.`;
    else passengerStep();
  };
}

// Passengers
function passengerStep(){
  const prefs = [...new Set(layout(query.cls).flat().map(s => s.type))];
  view.innerHTML = `<form id="people" novalidate><h2>Passenger details</h2>${Array.from({length:query.n}, (_,i) => `<fieldset><legend>Passenger ${i+1}</legend>
  <label>Name<input name="name"></label><label>Age<input name="age" type="number" min="0" max="120"></label><label>Gender<select name="gender">${options(["Female","Male","Other"],"Select")}</select></label>
  <label>ID type<select name="idType">${options(["Aadhaar","PAN","Passport","Voter ID"],"Select")}</select></label><label>ID number<input name="idNo"></label>
  <label>Preference<select name="pref">${options(prefs,"No preference")}</select></label><p class="error"></p></fieldset>`).join("")}
  ${query.mode === "bus" ? `<label>Boarding point<select id="board">${options(["Central bus stand","Bypass junction"])}</select></label>` : ""}<p class="error" id="group"></p><button class="primary">Review fare</button></form>`;
  $("#people").onsubmit = e => {
    e.preventDefault();
    const rules = {Aadhaar:/^\d{12}$/, PAN:/^[A-Z]{5}\d{4}[A-Z]$/, Passport:/^[A-Z]\d{7}$/, "Voter ID":/^[A-Z]{3}\d{7}$/};
    let valid = true;
    const people = [...view.querySelectorAll("fieldset")].map(f => {
      const p = Object.fromEntries([...f.querySelectorAll("[name]")].map(x => [x.name, x.value.trim()]));
      p.idNo = p.idNo.replace(/\s/g,"").toUpperCase();
      const msg = !/^[\p{L}\p{M} .'-]{2,60}$/u.test(p.name) ? "Enter a name (letters only, 2 or more)." : !/^\d+$/.test(p.age) || +p.age > 120 ? "Enter an age from 0 to 120."
        : !p.gender ? "Select a gender." : !p.idType ? "Select an ID type." : !rules[p.idType].test(p.idNo) ? `That is not a valid ${p.idType} number.` : "";
      f.querySelector(".error").textContent = msg; if (msg) valid = false;
      return {...p, age:+p.age};
    });
    if (!valid) return;
    if (people.some(p => p.age < 18) && !people.some(p => p.age >= 18)) return $("#group").textContent = "A passenger below 18 must travel with an adult.";
    review(assignSeats(people, trip.seats, trip.picked), $("#board")?.value);
  };
}

// Review and mock payment
function review(people, board){
  const fares = people.map(p => farePerPassenger(trip.service, query.cls, p));
  const amounts = {base:sum(fares,"base"), charges:sum(fares,"reservation")+sum(fares,"superfast"), gst:sum(fares,"gst"), discount:sum(fares,"discount"), total:sum(fares,"total")};
  view.innerHTML = `<div class="card"><h2>Review and pay</h2><div class="scroll"><table><tr><th>Passenger</th><th>Seat</th><th>Status</th><th>Fare</th></tr>${people.map((p,i) =>
    `<tr><td>${esc(p.name)}, ${p.age}</td><td>${p.seat ?? "-"} ${p.berth}${p.missed ? `<br><b>Preference not available (${p.pref})</b>` : ""}</td><td>${p.status}</td><td>${money(fares[i].total)}</td></tr>`).join("")}</table></div>
  <p>Base ${money(amounts.base)}, discount −${money(amounts.discount)}, charges ${money(amounts.charges)}, GST ${money(amounts.gst)}</p><h3>Total ${money(amounts.total)}</h3>
  <label>Payment (mock)<select><option>UPI</option><option>Card</option><option>Net banking</option></select></label><p><button id="back">Edit details</button> <button class="primary" id="pay">Pay ${money(amounts.total)} (demo)</button></p></div>`;
  $("#back").onclick = passengerStep;
  $("#pay").onclick = () => {
    const s = trip.service, pnr = String(Math.floor(1e9 + Math.random()*9e9));
    save([{pnr, serviceId:s.id, name:s.name, number:s.number, from:s.from, to:s.to, depart:s.depart, arrive:s.arrive, date:query.date, class:query.cls, board,
      passengers:people, amounts, bookedAt:new Date().toISOString(), status:"confirmed"}, ...load()]);
    ticket(pnr);
  };
}

// Ticket with Interleaved 2 of 5 barcode (10-digit PNR)
function barcode(canvas, digits){
  const P = ["nnwwn","wnnnw","nwnnw","wwnnn","nnwnw","wnwnn","nwwnn","nnnww","wnnwn","nwnwn"];
  let widths = "nnnn";
  for (let i = 0; i < digits.length; i += 2) for (let j = 0; j < 5; j++) widths += P[digits[i]][j] + P[digits[i+1]][j];
  widths += "wnn";
  const w = c => c === "w" ? 6 : 2, ctx = canvas.getContext("2d");
  canvas.width = [...widths].reduce((n,c) => n + w(c), 40); canvas.height = 70;
  ctx.fillStyle = "#fff"; ctx.fillRect(0,0,canvas.width,70); ctx.fillStyle = "#000";
  let x = 20; [...widths].forEach((c,i) => { if (i % 2 === 0) ctx.fillRect(x,5,w(c),60); x += w(c); });
}
function ticket(pnr){
  const b = load().find(x => x.pnr === pnr), by = new Date(when(b.date,b.depart) - 30*60000);
  view.innerHTML = `<article class="card" id="ticket"><h2>E-ticket (demo), PNR ${b.pnr}</h2><p><b>${b.name} (${b.number}), ${b.class}</b><br>${label(b.from)} to ${label(b.to)}<br>${b.date}, departs ${b.depart}, arrives ${b.arrive}${b.board ? `<br>Boarding: ${b.board}` : ""}</p>
  <p><b>Board by ${by.toTimeString().slice(0,5)} on ${iso(by)}</b> (30 minutes before departure). Status: ${b.status}.</p>
  <div class="scroll"><table><tr><th>Name</th><th>Age / gender</th><th>ID</th><th>Seat</th><th>Status</th></tr>${b.passengers.map(p => `<tr><td>${esc(p.name)}</td><td>${p.age}, ${p.gender}</td><td>${p.idType} ••••${esc(p.idNo.slice(-4))}</td><td>${p.seat ?? "-"} ${p.berth}</td><td>${b.status === "cancelled" ? "CAN" : p.status}</td></tr>`).join("")}</table></div>
  <p>Total paid ${money(b.amounts.total)}${b.refund ? `. Refunded ${money(b.refund.refunded)}, deducted ${money(b.refund.deducted)} (${b.refund.pct}%)` : ""}</p><canvas aria-label="Barcode of PNR ${b.pnr}"></canvas></article>
  <p class="no-print"><button id="print">Print</button> <button id="download">Download</button></p>`;
  const canvas = view.querySelector("canvas"); barcode(canvas, b.pnr);
  $("#print").onclick = () => print();
  $("#download").onclick = () => {
    const copy = $("#ticket").cloneNode(true), img = new Image(); img.src = canvas.toDataURL(); copy.querySelector("canvas").replaceWith(img);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`<meta charset="utf-8"><style>body{font-family:sans-serif}td,th{padding:4px 10px;text-align:left}</style>${copy.outerHTML}`], {type:"text/html"}));
    a.download = `ticket-${b.pnr}.html`; a.click();
  };
}

// My bookings and cancellation
function mine(){
  const all = load(); $("#error").textContent = "";
  view.innerHTML = "<h2>My bookings</h2>" + (all.map(b => `<article class="card row"><span><b>PNR ${b.pnr}</b>, ${STATIONS[b.from]} to ${STATIONS[b.to]}, ${b.date} ${b.depart}<br>${b.status}${b.refund ? `, refund ${money(b.refund.refunded)}` : ""}</span>
  <span><button data-view="${b.pnr}">View and download</button> ${b.status === "confirmed" && when(b.date,b.depart) > new Date() ? `<button data-cancel="${b.pnr}">Cancel booking</button>` : ""}</span></article>`).join("") || "<p>No bookings yet. Search for a journey to make one.</p>");
  view.querySelectorAll("[data-view]").forEach(x => x.onclick = () => ticket(x.dataset.view));
  view.querySelectorAll("[data-cancel]").forEach(x => x.onclick = () => askCancel(x.dataset.cancel));
}
function askCancel(pnr){
  const b = load().find(x => x.pnr === pnr), hours = (when(b.date,b.depart) - new Date()) / 36e5, r = cancellationRefund(b.amounts.total, hours);
  dialog.innerHTML = `<h3>Cancel PNR ${pnr}?</h3><p>${hours.toFixed(1)} hours remain before departure, so ${r.pct}% is deducted.</p><p>Slabs: over 48 h 10%, 12–48 h 25%, 4–12 h 50%, under 4 h no refund.</p>
  <p>Paid ${money(b.amounts.total)}<br>Deducted ${money(r.deducted)}<br><b>Refund ${money(r.refunded)}</b></p><button id="keep">Keep booking</button> <button class="primary" id="confirm">Cancel booking</button>`;
  dialog.showModal();
  $("#keep").onclick = () => dialog.close();
  $("#confirm").onclick = () => { save(load().map(x => x.pnr === pnr ? {...x, status:"cancelled", refund:r} : x)); dialog.close(); mine(); };
}
$("#nav-mine").onclick = mine;
$("#nav-home").onclick = () => { $("#error").textContent = ""; view.innerHTML = ""; };
