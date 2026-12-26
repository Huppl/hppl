"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { sbFetchContacts } from "@/lib/supabase";
import { DEFAULT_CONTACTS } from "@/data/site";
import type { Contact as ContactType } from "@/lib/types";
import { Icon, Star } from "./Icon";

function CopyEmail({ email }: { email: string }) {
  const { t } = useLang();
  const [state, setState] = useState<"copy" | "copied" | "copy_failed">("copy");
  useEffect(() => {
    if (state === "copy") return;
    const timeout = setTimeout(() => setState("copy"), 2500);
    return () => clearTimeout(timeout);
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setState("copied");
    } catch {
      setState("copy_failed");
    }
  }
  return (
    <button className="copy circle" onClick={copy} aria-label={t("copy")} title={t("copy")}>
      <Icon name={state === "copied" ? "check" : "copy"} size={18} />
      <span role="status">{state !== "copy" && t(state)}</span>
    </button>
  );
}

export function Contact() {
  const { t } = useLang();
  const [contacts, setContacts] = useState<ContactType[]>(DEFAULT_CONTACTS);
  useEffect(() => {
    sbFetchContacts()
      .then((list) => {
        if (list.length) setContacts(list);
      })
      .catch((e) => console.error("Contacts load failed:", e));
  }, []);

  return (
    <footer id="contact" className="section wrap">
      <h2>
        {t("contact_title")} <Star />
      </h2>
      <p>{t("contact_desc")}</p>
      <div className="socials">
        {contacts
          .filter((c) => c.url)
          .map((c) => {
            const email = c.url.startsWith("mailto:") ? c.url.slice(7).split("?")[0] : "";
            return (
              <div key={c.id}>
                <a href={c.url}>
                  {email || c.label || t("contact_fallback")} <Icon name="diagonal" />
                </a>
                {email && <CopyEmail email={email} />}
              </div>
            );
          })}
      </div>
      <div className="colophon">
        <span>
          © {new Date().getFullYear()} {t("first_name")} {t("surname")}
        </span>
        <a href="#top">
          {t("top")} <Icon name="down" size={16} />
        </a>
      </div>
    </footer>
  );
}
