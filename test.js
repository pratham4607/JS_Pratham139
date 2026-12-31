const {farePerPassenger:f, cancellationRefund:c, durationMinutes:d} = require("./js/logic.js");
const assert = require("assert"), service = {distanceKm:350, type:"superfast"};
console.table(["2S","SL","3A","2A","1A"].flatMap(cls => [30,65,8,3].map(age => ({cls, age, ...f(service,cls,{age})}))));
assert.strictEqual(f(service,"SL",{age:30}).gst, 0);
assert(f(service,"3A",{age:30}).gst > 0);
assert.deepStrictEqual([50,24,8,2].map(h => c(1000,h).pct), [10,25,50,100]);
assert.strictEqual(d("23:30","05:10"), 340);
console.log("All checks passed");
