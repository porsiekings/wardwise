// Creates (or updates) a platform owner account. Used by create-owner.mjs and
// by the browser-test setup. Needs the server's secret key, never the browser's.
import { createClient } from "@supabase/supabase-js";

export async function ensureOwner({ url, secretKey, email, password, fullName }) {
  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let userId;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (data?.user) {
    userId = data.user.id;
  } else if (error?.code === "email_exists" || /already/i.test(error?.message ?? "")) {
    // The account exists already: find it and set the new password.
    for (let page = 1; !userId; page++) {
      const { data: list, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (listError) throw listError;
      userId = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
      if (list.users.length < 200) break;
    }
    if (!userId) throw error;
    const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password });
    if (updateError) throw updateError;
  } else {
    throw error;
  }

  const { error: registerError } = await admin.rpc("platform_register_owner", {
    p_user_id: userId,
    p_full_name: fullName,
  });
  if (registerError) throw registerError;
  return userId;
}
