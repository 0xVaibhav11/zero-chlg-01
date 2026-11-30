import { resolveDateRange } from "../lib/date-range";

const phrases = process.argv.slice(2);
for (const phrase of phrases.length ? phrases : ["last week", "this month"]) {
  const { startDate, endDate } = resolveDateRange(phrase);
  console.log(`${phrase} -> ${startDate} to ${endDate}`);
}
