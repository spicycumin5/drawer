"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { accountClient, hasAccounts } from "@/lib/accounts";
import { accountStore } from "@/lib/store/account";
import { localStore } from "@/lib/store/local";
import { SignIn } from "./SignIn";
import { Workspace } from "./Workspace";

type Person = { id: string; email: string };

function Account({ db, person }: { db: SupabaseClient; person: Person }) {
  const store = useMemo(() => accountStore(db, person.id), [db, person.id]);
  return <Workspace store={store} account={{ email: person.email, signOut: () => void db.auth.signOut({ scope: "local" }) }} />;
}

function Door() {
  const [db, setDb] = useState<SupabaseClient | null>(null);
  const [person, setPerson] = useState<Person | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = () => {};
    let left = false;
    accountClient().then(
      (client) => {
        if (left) return;
        setDb(client);
        const { data } = client.auth.onAuthStateChange((_event, session) =>
          setPerson(session ? { id: session.user.id, email: session.user.email ?? "" } : null));
        stop = () => data.subscription.unsubscribe();
      },
      () => { if (!left) setFailed(true); },
    );
    return () => { left = true; stop(); };
  }, []);

  if (failed) return <main className="sign-in"><p role="alert">Drawer couldn&rsquo;t load. Check your connection and refresh.</p></main>;
  if (!db || person === undefined) return null;
  return person ? <Account key={person.id} db={db} person={person} /> : <SignIn db={db} />;
}

export const App = () => (hasAccounts ? <Door /> : <Workspace store={localStore} />);
