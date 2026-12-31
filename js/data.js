// Deterministic seeded dataset: 20 routes, 3-6 services each.
const STATIONS = {MAS:"Chennai",SBC:"Bengaluru",CBE:"Coimbatore",MDU:"Madurai",SA:"Salem",MYS:"Mysuru",HYB:"Hyderabad",ERS:"Kochi",CAPE:"Kanyakumari",PDY:"Puducherry",TPJ:"Tiruchirappalli",KPD:"Vellore",TPTY:"Tirupati",TVC:"Thiruvananthapuram",MAQ:"Mangaluru",BZA:"Vijayawada",CSMT:"Mumbai",PUNE:"Pune",ED:"Erode"};
const ROUTES = "MAS-SBC-350 MAS-CBE-500 MAS-MDU-460 MAS-SA-340 SBC-MYS-145 SBC-HYB-570 CBE-ERS-190 MDU-CAPE-245 MAS-PDY-165 SA-TPJ-140 MAS-KPD-140 MAS-TPTY-135 ERS-TVC-205 SBC-MAQ-350 HYB-BZA-275 CSMT-PUNE-150 PUNE-SBC-840 MDU-CBE-215 TPJ-ED-145 SBC-MAS-350".split(" ");
function seeded(seed){ return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const hhmm = m => String(Math.floor(m/60)%24).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const SERVICES = ROUTES.flatMap((route, r) => {
  const [a, b, km] = route.split("-"), rand = seeded(r + 7);
  const total = 3 + r % 4;                         // 3 to 6 services
  return Array.from({length: total}, (_, i) => {
    const mode = i % 3 === 2 ? "bus" : "train";
    const start = (i === 0 ? 1410 : Math.floor(rand()*1440));   // first one leaves 23:30 (overnight)
    const mins = Math.round(+km / (mode === "bus" ? 45 : 58) * 60);
    const ids = mode === "train" ? ["2S","SL","3A","2A","1A"] : ["SEATER","SLEEPER","AC"];
    const classes = Object.fromEntries(ids.map(c => [c, {available: rand() < .12 ? 0 : 2 + Math.floor(rand()*30)}]));
    const mid = Object.keys(STATIONS).filter(c => c !== a && c !== b)[r % 17];
    return { id:`${mode[0].toUpperCase()}${r}-${i}`, mode, type: mode === "train" && i % 2 === 0 ? "superfast" : mode,
      name: mode === "train" ? `${STATIONS[b]} ${i%2 ? "Express" : "Superfast"}` : ["GreenLine","MetroLink","Night Rider"][r%3]+" Travels",
      number: String((mode === "train" ? 12000 : 400) + r*10 + i), from:a, to:b, distanceKm:+km,
      depart: hhmm(start), arrive: hhmm(start + mins), runningDays: i === 3 ? [1,3,5] : [0,1,2,3,4,5,6],
      classes, stops: [{code: mid, arrive: hhmm(start + Math.round(mins/2))}],
      amenities: mode === "train" ? ["Charging point", i%2 ? "Pantry" : "Bedroll on AC"] : ["Water","Charging point"] };
  });
});
