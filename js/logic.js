const RATE_PER_KM = {"2S":0.35,SL:0.55,"3A":1.45,"2A":2.05,"1A":3.50, SEATER:1.00,SLEEPER:1.40,AC:1.90};
const AC_CLASSES = ["3A","2A","1A","AC"];
function farePerPassenger(service, cls, passenger){
  if (passenger.age < 5) return {base:0,reservation:0,superfast:0,discount:0,gst:0,total:0};   // below 5 travels free
  const base = Math.round(service.distanceKm * RATE_PER_KM[cls] * 100);                        // paise
  const reservation = cls === "2S" || cls === "SEATER" ? 1500 : 4000;
  const superfast = service.type === "superfast" ? 3000 : 0;
  const discount = passenger.age >= 60 ? Math.round(base*0.30) : passenger.age < 12 ? Math.round(base*0.50) : 0;
  const gst = AC_CLASSES.includes(cls) ? Math.round((base - discount + reservation) * 0.05) : 0;
  return {base,reservation,superfast,discount,gst,total: base - discount + reservation + superfast + gst};
}
function cancellationRefund(total, hours){
  const pct = hours > 48 ? 10 : hours > 12 ? 25 : hours > 4 ? 50 : 100;
  const deducted = Math.round(total*pct/100);
  return {pct, deducted, refunded: total - deducted};
}
function durationMinutes(depart, arrive){
  const [dh,dm] = depart.split(":").map(Number), [ah,am] = arrive.split(":").map(Number);
  const mins = (ah*60+am) - (dh*60+dm);
  return mins < 0 ? mins + 1440 : mins;
}
// Berth layout as data: one array per bay; null is the aisle.
function layout(cls){
  const bays = {SL:["LB","MB","UB","LB","MB","UB","SL","SU"], "3A":["LB","MB","UB","LB","MB","UB","SL","SU"],
    "2A":["LB","UB","LB","UB","SL","SU"], "1A":["LB","UB","LB","UB"], SLEEPER:["LB","UB","LB","UB"]}[cls]
    || ["Window","Aisle","Aisle","Window"];
  const count = bays.length === 8 || cls === "1A" ? 4 : 6;
  let no = 0;
  return Array.from({length:count}, () => bays.map(type => ({no: ++no, type})));
}
// State of every seat. The number left open always equals the listed availability (capped by coach size).
function seatMap(service, cls, date, taken = []){
  const seats = layout(cls).flat(), open = service.classes[cls].available;
  let seed = [...(service.id+cls+date)].reduce((n,c) => (n*31 + c.charCodeAt(0)) % 99991, 7);
  const order = seats.map(s => [seed = (seed*75) % 65537, s]).sort((x,y) => x[0]-y[0]).map(x => x[1]);
  order.forEach((s,i) => s.state = i >= open || taken.includes(s.no) ? "booked" : s.type === "SL" ? "rac" : "vacant");
  if (service.mode === "bus") seats.forEach(s => { if (s.state === "vacant" && s.no <= 4) s.state = "ladies"; });
  return seats;
}
const ladiesOk = (seat, p) => seat.state !== "ladies" || p.gender === "Female" || p.age < 12;
// Keeps user-picked seats if given, otherwise uses any open seat. Preference first; no seat left means waitlist.
function assignSeats(passengers, seats, picked){
  const pool = seats.filter(s => picked.length ? picked.includes(s.no) : s.state !== "booked");
  let wl = 0;
  return passengers.map(p => {
    let i = pool.findIndex(s => s.type === p.pref && ladiesOk(s,p));
    if (i < 0) i = pool.findIndex(s => ladiesOk(s,p));
    if (i < 0) return {...p, seat:null, berth:"-", status:"WL"+(++wl), missed: !!p.pref};
    const s = pool.splice(i,1)[0];
    return {...p, seat:s.no, berth:s.type, status: s.state === "rac" ? "RAC" : "CNF", missed: !!p.pref && p.pref !== s.type};
  });
}
if (typeof module !== "undefined") module.exports = {farePerPassenger, cancellationRefund, durationMinutes};
