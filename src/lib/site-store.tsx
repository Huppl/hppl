"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { DEFAULT_CONTACTS } from "@/data/site";
import {
  createDefaultSiteContent,
  parseSiteContent,
  serializeSiteContent,
} from "@/lib/site-content";
import {
  sbFetchContactsWithStatus,
  sbFetchLaboratoryWithStatus,
  sbSaveLaboratory,
} from "@/lib/supabase";
import type { Contact, DbResult, SiteContentConfig } from "@/lib/types";

interface SiteContentContextValue {
  siteContent: SiteContentConfig;
  setSiteContent: React.Dispatch<React.SetStateAction<SiteContentConfig>>;
  contacts: Contact[];
  setContacts: React.Dispatch<React.SetStateAction<Contact[]>>;
  loaded: boolean;
  connected: boolean;
  loadError: string | null;
  contactsError: string | null;
  reloadSiteContent: () => Promise<void>;
  reloadContacts: () => Promise<void>;
  saveSiteContent: (next: SiteContentConfig) => Promise<DbResult>;
}

const SiteContentContext = createContext<SiteContentContextValue | null>(null);

export function SiteContentProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [siteContent, setSiteContent] = useState<SiteContentConfig>(() =>
    createDefaultSiteContent(),
  );
  const [contacts, setContacts] = useState<Contact[]>(DEFAULT_CONTACTS);
  const [loaded, setLoaded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [contactsError, setContactsError] = useState<string | null>(null);

  const reloadSiteContent = useCallback(async () => {
    const [labRes, contactsRes] = await Promise.all([
      sbFetchLaboratoryWithStatus(),
      sbFetchContactsWithStatus(),
    ]);

    setSiteContent(parseSiteContent(labRes.data.content));
    setConnected(labRes.connected || contactsRes.connected);
    setLoadError(labRes.error);

    if (contactsRes.connected) {
      setContacts(contactsRes.data);
      setContactsError(null);
    } else {
      setContactsError(contactsRes.error);
    }

    setLoaded(true);
  }, []);

  const reloadContacts = useCallback(async () => {
    const contactsRes = await sbFetchContactsWithStatus();
    if (contactsRes.connected) {
      setContacts(contactsRes.data);
      setContactsError(null);
    } else {
      setContactsError(contactsRes.error);
    }
  }, []);

  useEffect(() => {
    reloadSiteContent();
  }, [reloadSiteContent]);

  const saveSiteContent = useCallback(
    async (next: SiteContentConfig): Promise<DbResult> => {
      const serialized = serializeSiteContent(next);
      const res = await sbSaveLaboratory(serialized);
      if (res.ok) {
        setSiteContent(parseSiteContent(serialized));
        setConnected(true);
        setLoadError(null);
      }
      return res;
    },
    [],
  );

  return (
    <SiteContentContext.Provider
      value={{
        siteContent,
        setSiteContent,
        contacts,
        setContacts,
        loaded,
        connected,
        loadError,
        contactsError,
        reloadSiteContent,
        reloadContacts,
        saveSiteContent,
      }}
    >
      {children}
    </SiteContentContext.Provider>
  );
}

export function useSiteContent(): SiteContentContextValue {
  const ctx = useContext(SiteContentContext);
  if (!ctx) {
    throw new Error("useSiteContent must be used within <SiteContentProvider>");
  }
  return ctx;
}
