// npm run demo:chats            (add -- --online for the online sample Samdeb)
// Step 7: one short invented chat between the sample parent and the sample Mathematics teacher
// (CLAUDE.md rule 6). So the parent may write to her, the teacher also teaches Mathematics in the
// classes of the parent's children. Run after demo:profiles. Safe to run again.
import { createClient } from "@supabase/supabase-js";
import { addSampleChats } from "./sample-chats.mjs";
import { target } from "./target.mjs";

const { url, secretKey, wantSchool } = await target();
const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

for (const subdomain of ["samdeb", "echelon"].filter(wantSchool)) await addSampleChats(db, subdomain);
