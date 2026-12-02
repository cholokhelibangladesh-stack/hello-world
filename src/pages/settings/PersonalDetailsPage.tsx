import { useEffect, useState } from "react";
import { normalisePhone, toAsciiDigits } from "@/lib/normalize";
import { formatBdPhone, nameProblem, phoneProblem } from "@/lib/validate";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import SettingsShell from "@/components/settings/SettingsShell";
import { SettingsCard } from "@/components/settings/SettingsControls";

const inputClass =
  "h-12 w-full rounded-xl bg-secondary px-4 text-[16px] text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring disabled:opacity-60";

const splitName = (full: string | null | undefined) => {
  const s = (full ?? "").trim();
  if (!s) return { first: "", last: "" };
  const parts = s.split(/\s+/);
  return { first: parts[0], last: parts.slice(1).join(" ") };
};

const PersonalDetailsPage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [dob, setDob] = useState("");
  const [phone, setPhone] = useState("");
  const [initial, setInitial] = useState({ first: "", last: "", dob: "", phone: "" });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data: prof }, { data: priv }] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("user_id", user.id).maybeSingle(),
        supabase.from("profile_private").select("date_of_birth, phone").eq("user_id", user.id).maybeSingle(),
      ]);
      const data = { full_name: prof?.full_name, date_of_birth: priv?.date_of_birth, phone: priv?.phone };
      const { first: f, last: l } = splitName(data?.full_name);
      const next = {
        first: f,
        last: l,
        dob: data?.date_of_birth ?? "",
        phone: data?.phone ?? "",
      };
      setFirst(next.first);
      setLast(next.last);
      setDob(next.dob);
      setPhone(next.phone);
      setInitial(next);
      setLoading(false);
    })();
  }, [user]);

  const dirty =
    first !== initial.first ||
    last !== initial.last ||
    dob !== initial.dob ||
    phone !== initial.phone;

  // Errors appear once a field has been left, and Save stays off while anything is wrong.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const blur = (k: string) => () => setTouched((x) => ({ ...x, [k]: true }));
  const nameMsg = (v: string, required: boolean) => {
    if (!v.trim()) return required ? "Enter your first name" : null;
    const p = nameProblem(v);
    return p === "auth.err.name" ? "Use 2 to 100 characters" : p ? "Use letters only, no numbers or links" : null;
  };
  const firstErr = nameMsg(first, true);
  const lastErr = nameMsg(last, false);
  const phoneNorm = normalisePhone(phone);
  const pp = phone.trim() ? phoneProblem(phoneNorm) : null;
  const phoneErr = pp === "auth.err.phoneBd" ? "Bangladeshi mobile numbers have 11 digits and start with 013 to 019" : pp ? "Enter a valid number, for example +8801712345678" : null;
  const invalid = !!(firstErr || lastErr || phoneErr);
  const Err = ({ show, msg }: { show: boolean; msg: string | null }) => (show && msg ? <span className="mt-1 block text-[12px] text-destructive" role="alert">{msg}</span> : null);

  const reset = () => {
    setFirst(initial.first);
    setLast(initial.last);
    setDob(initial.dob);
    setPhone(initial.phone);
  };

  const save = async () => {
    if (!user) return;
    const trimmedFirst = first.trim();
    const trimmedLast = last.trim();
    // Check everything before writing anything, so a bad phone number never leaves a half-saved name.
    if (invalid) { setTouched({ first: true, last: true, phone: true }); toast.error(firstErr ?? lastErr ?? phoneErr ?? "Check your details"); return; }
    setSaving(true);
    const full_name = [trimmedFirst, trimmedLast].filter(Boolean).join(" ");
    const { error: profError } = await supabase.from("profiles").update({ full_name }).eq("user_id", user.id);
    const cleanPhone = phoneNorm;
    // Date of birth is fixed after sign-up (it decides guardian consent), so only the phone is written.
    const { error: privError } = await supabase
      .from("profile_private")
      .upsert({ user_id: user.id, phone: cleanPhone || null }, { onConflict: "user_id" });
    const error = profError ?? privError;
    setSaving(false);
    if (error) {
      toast.error("Couldn't save your details", { description: error.message });
      return;
    }
    setInitial({ first: trimmedFirst, last: trimmedLast, dob, phone: cleanPhone });
    toast.success("Personal details updated");
  };

  return (
    <SettingsShell
      title="Personal details"
      description="Your name, contact, and date of birth"
    >
      {loading ? (
        <div className="grid place-items-center py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          <SettingsCard>
            <div className="space-y-3 p-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium   text-muted-foreground">
                  Email
                </span>
                <input
                  type="email"
                  value={user?.email ?? ""}
                  disabled
                  className={inputClass}
                />
                <span className="mt-1 block text-[11px] text-foreground/45">
                  Contact support to change the email on your account.
                </span>
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium   text-muted-foreground">
                    First name
                  </span>
                  <input
                    type="text"
                    value={first}
                    onChange={(e) => setFirst(e.target.value)}
                    onBlur={blur("first")}
                    aria-invalid={!!(touched.first && firstErr)}
                    maxLength={60}
                    placeholder="First name"
                    className={inputClass}
                    autoComplete="given-name"
                  />
                  <Err show={!!touched.first} msg={firstErr} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium   text-muted-foreground">
                    Last name
                  </span>
                  <input
                    type="text"
                    value={last}
                    onChange={(e) => setLast(e.target.value)}
                    onBlur={blur("last")}
                    aria-invalid={!!(touched.last && lastErr)}
                    maxLength={60}
                    placeholder="Last name"
                    className={inputClass}
                    autoComplete="family-name"
                  />
                  <Err show={!!touched.last} msg={lastErr} />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium   text-muted-foreground">
                    Date of birth
                  </span>
                  <input
                    type="date"
                    value={dob}
                    disabled
                    readOnly
                    className={inputClass}
                  />
                  <span className="mt-1 block text-[11px] text-foreground/45">
                    Set at sign-up. Message the Cholo Kheli team if it's wrong.
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium   text-muted-foreground">
                    Phone number
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(toAsciiDigits(e.target.value))}
                    onBlur={() => { if (!pp && phone.trim()) setPhone(phoneNorm); blur("phone")(); }}
                    aria-invalid={!!(touched.phone && phoneErr)}
                    maxLength={20}
                    placeholder="01712-345678"
                    className={inputClass}
                    autoComplete="tel"
                  />
                  <Err show={!!touched.phone} msg={phoneErr} />
                  {!phoneErr && phoneNorm.startsWith("+880") && <span className="mt-1 block text-[12px] text-muted-foreground">Saved as {formatBdPhone(phoneNorm)}</span>}
                </label>
              </div>
            </div>
          </SettingsCard>

          <div className="sticky bottom-4 z-10 mt-4 flex gap-2">
            <button
              type="button"
              onClick={reset}
              disabled={!dirty || saving}
              className="flex-1 rounded-xl bg-card py-2.5 text-[15px] font-medium text-foreground/80  transition disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving}
              className="flex-1 rounded-xl bg-primary py-2.5 text-[15px] font-semibold text-white shadow-lg shadow-[hsl(var(--teal-deep))]/25 transition disabled:opacity-40"
            >
              {saving ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving
                </span>
              ) : (
                <span className="inline-flex items-center justify-center gap-2">
                  <Save className="h-4 w-4" /> Save changes
                </span>
              )}
            </button>
          </div>
        </>
      )}
    </SettingsShell>
  );
};

export default PersonalDetailsPage;
