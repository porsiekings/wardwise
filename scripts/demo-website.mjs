// npm run demo:website
// Fills the demo schools' websites with invented text and, with the owner's permission
// (24 October 2026), free stock photos from Unsplash. Online (`-- --online`), Samdeb only, until
// Samdeb's own photos arrive (owner, 24 November 2026); they replace these in the editor.
// Fake street, clearly fake phone numbers (0800 000 ...) and .test emails (CLAUDE.md rule 6).
//
// npm run demo:website -- --test-photos
// The same content with made-up "photos" drawn here instead (nothing downloaded). GitHub uses
// this so the speed check measures a homepage with real-sized photos (owner, 24 October 2026).
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { target } from "./target.mjs";

const { online, url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false } });

const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString();
const inDays = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

const testPhotos = process.argv.includes("--test-photos");

// A made-up photo: soft colour blobs over fine grain, so it weighs about what a real
// 1400px photo does (flat colour would be unfairly small and fast).
async function drawnPhoto(seed) {
  const width = 1400, height = 1050;
  let n = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const blobs = Array.from({ length: 7 }, () =>
    `<circle cx="${rnd() * width}" cy="${rnd() * height}" r="${150 + rnd() * 350}" fill="hsl(${Math.floor(rnd() * 360)} 55% ${35 + rnd() * 30}%)"/>`,
  ).join("");
  const art = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="hsl(${Math.floor(rnd() * 360)} 30% 45%)"/>${blobs}</svg>`,
  );
  const grain = await sharp({ create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 40 } } })
    .blur(0.6)
    .png()
    .toBuffer();
  return sharp(art).blur(40).composite([{ input: grain, blend: "overlay" }]).jpeg({ quality: 78 }).toBuffer();
}

// Free Unsplash photos (or drawn test photos), saved into the school's own local photo folder.
async function photo(schoolId, unsplashId) {
  const path = `${schoolId}/demo/${testPhotos ? "test-" : ""}${unsplashId}.jpg`;
  const { data: existing } = await db.storage.from("school-website").list(`${schoolId}/demo`, { search: path.split("/").pop() });
  if (existing?.length) return path;
  if (testPhotos) {
    const { error } = await db.storage
      .from("school-website")
      .upload(path, await drawnPhoto(unsplashId), { contentType: "image/jpeg", upsert: true });
    if (error) throw new Error(`Could not store a test photo: ${error.message}`);
    return path;
  }
  const res = await fetch(`https://images.unsplash.com/photo-${unsplashId}?w=1400&q=78&fm=jpg&fit=crop`);
  if (!res.ok) throw new Error(`Could not download a demo photo (${res.status}).`);
  const { error } = await db.storage
    .from("school-website")
    .upload(path, Buffer.from(await res.arrayBuffer()), { contentType: "image/jpeg", upsert: true });
  if (error) throw new Error(`Could not store a demo photo: ${error.message}`);
  return path;
}

const SAMDEB = {
  settings: {
    motto: "Learning with purpose, growing with character.",
    welcome: "A caring secondary school in Ikotun, Lagos, where every student is known, challenged and encouraged.",
    address: "12 Demo Street, Ikotun, Lagos",
    phone: "+2348000000010",
    whatsapp: "+2348000000011",
    email: "hello@samdeb.wardwise.test",
    office_hours: "Monday to Friday, 7:30 am to 4:00 pm",
  },
  prints: [
    ["1632215863153-0dae7657d0a9", "best friends, JSS 2"],
    ["1728743264687-d96fbda27a88", "exam season focus"],
    ["1766297248084-b32bacb4a1e4", "science is fun!"],
    ["1548102249-acdce64fffbd", "off home after school"],
  ],
  day: [
    ["7:30", "Arrive", "Through the gate", "Students tap their ID card at the gate as they come in.", "1548102268-3d7dc56b01e1"],
    ["8:00", "Assembly", "We start together", "The anthem, a song, the day's news and a thought to carry through the day.", "1632215865645-3efa9af21424"],
    ["9:00", "Lessons", "Small classes, real attention", "Every student is seen and heard, and nobody gets left behind.", "1687794504223-8bdc02e25ef6"],
    ["11:00", "Science", "Hands-on in the lab", "Real equipment brings Biology, Chemistry and Physics to life.", "1766297248084-b32bacb4a1e4"],
    ["1:30", "Library", "Quiet time to read", "The library is open to every class, every day.", "1716654716572-7b13ad56ba63"],
    ["3:30", "Home", "Off home, safely", "Students check out at the gate on their way home.", "1548102249-acdce64fffbd"],
  ],
  houses: [
    { name: "Green House", value: "Growth", colour: "brand", points: 58 },
    { name: "Gold House", value: "Courage", colour: "gold", points: 64 },
    { name: "Blue House", value: "Wisdom", colour: "blue", points: 51 },
    { name: "Red House", value: "Service", colour: "red", points: 47 },
  ],
  life: [
    ["Academics", "Strong foundations", "Careful teaching in English, Mathematics and the sciences, building towards WAEC and NECO.", ["Small classes in every year", "Science and ICT labs", "Extra lessons before exams"], "1567057420215-0afa9aa9253a"],
    ["Sports", "Four houses, one team", "Green, Gold, Blue and Red houses meet on the field every term.", ["Inter-house sports every term", "Football, athletics and more", "Everyone takes part"], "1632215863479-201029d93143"],
    ["Clubs and arts", "Something for every talent", "From debate to drama, music to the press club, students find what lights them up.", ["Debate and press clubs", "Music and drama", "Science club"], "1716654716572-7b13ad56ba63"],
    ["Care and safety", "Known, and kept safe", "Students check in and out at the gate, and parents get a message each time.", ["A message when your child arrives", "And when they leave", "A named teacher for every class"], "1536337005238-94b997371b40"],
  ],
  quotes: [
    { text: "My son's teachers know exactly where he's strong and where he needs a push.", who: "Parent of a JSS 2 student (demo)" },
    { text: "The message when she arrives each morning gives me real peace of mind at work.", who: "Parent of an SS 1 student (demo)" },
    { text: "We visited three schools. Samdeb was the one that felt like a family.", who: "Parent of a JSS 1 student (demo)" },
  ],
  gallery: [
    ["1632215863153-0dae7657d0a9", "friends outside the classrooms"],
    ["1728743264687-d96fbda27a88", "deep in a good book"],
    ["1567057420215-0afa9aa9253a", "writing practice"],
    ["1536337005238-94b997371b40", "proud of today's work"],
    ["1473649085228-583485e6e4d7", "afternoon class"],
    ["1551241681-2aae145af5df", "group work"],
    ["1617057119499-aea7d3eaef02", "big smiles"],
    ["1632215863479-201029d93143", "end of the school day"],
  ],
  about: `Samdeb School began with a simple belief: every child can do well when they are known by name, taught with care and expected to give their best.

Today our students learn in small classes, guided by teachers who know each of them well. We prepare them for WAEC, NECO and the years beyond, with strong foundations in English, Mathematics and the sciences.

## What we value
- **Excellence:** we aim high in everything we do.
- **Character:** honesty, kindness and responsibility.
- **Service:** to our families, our community and Nigeria.

## Safe every day
Every student checks in and out at the gate with their own ID card, and parents get a message each time.`,
  admissions: `We welcome applications for JSS 1 and, where places allow, other classes.

## How to apply
1. Visit the school office or call us to collect an application form.
2. Return the completed form with two passport photographs and a copy of the birth certificate.
3. Your child sits a short entrance assessment in English and Mathematics.
4. We invite you for a friendly meeting with the principal.

## What to bring
- The last school report
- Birth certificate
- Two passport photographs`,
  news: [
    { title: "Inter-house sports day", body: "Green, Gold, Blue and Red houses go head to head on the school field. Parents are warmly invited.", event_date: inDays(14), published_at: daysAgo(1), image: ["1632215865645-3efa9af21424", "Students cheering together"] },
    { title: "JSS 3 students visit a science museum", body: "Our JSS 3 class spent a day learning about energy, space and the human body.", published_at: daysAgo(6), image: ["1766297248084-b32bacb4a1e4", "A student looking through a microscope"] },
    { title: "Second term resumes", body: "Welcome back! Lessons start at 8:00 am. Please make sure students wear full uniform.", published_at: daysAgo(20), image: ["1632215861513-130b66fe97f4", "A student reading aloud to her class"] },
    { title: "Draft: end-of-term concert", body: "Not published yet, so visitors can't see this.", status: "draft" },
  ],
};

const ECHELON = {
  settings: {
    motto: "Excellence in every step",
    welcome: "A forward-looking secondary school where curious minds become confident leaders.",
    address: "4 Example Close, Lagos",
    phone: "+2348000000020",
    email: "hello@echelon.wardwise.test",
    office_hours: "Monday to Friday, 8:00 am to 4:00 pm",
  },
  about: `Echelon School helps students build the knowledge, habits and confidence to lead.

## Our approach
- Strong teaching in every subject
- Clubs and competitions that stretch every student
- Close partnership with parents`,
  admissions: `Applications are open for JSS 1. Call the school office to book a visit and an entrance assessment.`,
  news: [{ title: "Echelon wins the inter-school debate", body: "Our SS 2 team brought home the trophy.", published_at: daysAgo(3) }],
};

async function fill(subdomain, site) {
  const { data: school, error } = await db.rpc("school_public", { p_subdomain: subdomain });
  if (error || !school?.length) {
    console.log(`Skipped ${subdomain}: school not found`);
    return;
  }
  const id = school[0].id;
  const check = (result, what) => {
    if (result.error) throw new Error(`${subdomain} ${what}: ${result.error.message}`);
  };
  const p = (unsplashId) => photo(id, unsplashId);

  const sections = {
    prints: await Promise.all((site.prints ?? []).map(async ([u, caption]) => ({ path: await p(u), caption }))),
    day: await Promise.all((site.day ?? []).map(async ([time, label, title, text, u]) => ({ time, label, title, text, path: await p(u) }))),
    houses: site.houses ?? [],
    life: await Promise.all((site.life ?? []).map(async ([tab, title, text, facts, u]) => ({ tab, title, text, facts, path: await p(u) }))),
    quotes: site.quotes ?? [],
  };
  check(await db.from("website_settings").upsert({ school_id: id, ...site.settings, ...sections }), "details");
  check(
    await db.from("website_page").upsert([
      { school_id: id, page: "about", body: site.about },
      { school_id: id, page: "admissions", body: site.admissions },
    ]),
    "pages",
  );
  check(await db.from("news_post").delete().eq("school_id", id), "old news");
  const news = await Promise.all(
    site.news.map(async (n) => ({
      school_id: id,
      title: n.title,
      body: n.body,
      event_date: n.event_date ?? null,
      status: n.status ?? "published",
      published_at: n.status === "draft" ? null : n.published_at,
      image_path: n.image ? await p(n.image[0]) : null,
      image_alt: n.image ? n.image[1] : null,
    })),
  );
  check(await db.from("news_post").insert(news), "news");
  check(await db.from("gallery_photo").delete().eq("school_id", id), "old gallery");
  if (site.gallery) {
    const rows = await Promise.all(
      site.gallery.map(async ([u, caption], i) => ({ school_id: id, image_path: await p(u), caption, sort_order: i })),
    );
    check(await db.from("gallery_photo").insert(rows), "gallery");
  }
  console.log(`${subdomain}: demo website ready`);
}

await fill("samdeb", SAMDEB);
if (wantSchool("echelon")) await fill("echelon", ECHELON);
console.log(
  online
    ? "\nOpen https://samdeb-wardwise.vercel.app (pages refresh within a minute).\n"
    : "\nOpen e.g. http://samdeb.localhost:3002 (pages refresh within a minute).\n",
);
