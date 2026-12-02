import type { Occurrence } from "@almanac/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { releaseSelection } from "../calendar/selection";
import { useIsDesktop } from "../components/viewport";
import { registerCommand } from "../layout/commands";
import { usePathname } from "../router";
import {
  quickSession,
  releasesSelection,
  type CloseReason,
  type CreateInit,
  type QuickCreateInit,
  type Session,
} from "./editor-session";
import type { FormSeed } from "./editor-state";
import { EventForm } from "./EventForm";
import { QuickCreate } from "./QuickCreate";

export interface EventEditor {
  openCreate(init?: CreateInit): void;
  openQuickCreate(init: QuickCreateInit): void;
  openEdit(occurrence: Occurrence): void;
}

const NOTHING: EventEditor = {
  openCreate: () => undefined,
  openQuickCreate: () => undefined,
  openEdit: () => undefined,
};

const EditorContext = createContext<EventEditor>(NOTHING);

export function EventEditorProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const opened = useRef(0);
  const desktop = useIsDesktop();
  const desktopNow = useRef(desktop);
  useLayoutEffect(() => {
    desktopNow.current = desktop;
  });

  const openCreate = useCallback((init: CreateInit = {}) => {
    releaseSelection();
    setSession({ kind: "create", key: ++opened.current, seed: init });
  }, []);

  const openQuickCreate = useCallback((init: QuickCreateInit) => {
    if (!desktopNow.current) {
      releaseSelection();
      setSession({
        kind: "create",
        key: ++opened.current,
        seed: { start: init.start, end: init.end, allDay: init.allDay },
      });
      return;
    }
    const key = ++opened.current;
    setSession((current) => quickSession(current, init, key));
  }, []);

  const openEdit = useCallback((occurrence: Occurrence) => {
    releaseSelection();
    setSession({ kind: "edit", key: ++opened.current, occurrence });
  }, []);

  const closeQuick = useCallback((reason: CloseReason) => {
    if (releasesSelection(reason)) releaseSelection();
    setSession(null);
  }, []);

  const moreOptions = useCallback((seed: FormSeed) => {
    releaseSelection();
    setSession({ kind: "create", key: ++opened.current, seed });
  }, []);

  const closeForm = useCallback(() => setSession(null), []);

  const pathname = usePathname();
  const [pathShown, setPathShown] = useState(pathname);
  if (pathShown !== pathname) {
    setPathShown(pathname);
    if (session?.kind === "quick") setSession(null);
  }
  useEffect(() => {
    releaseSelection();
  }, [pathname]);

  useEffect(() => registerCommand("create", () => openCreate()), [openCreate]);

  const editor = useMemo<EventEditor>(
    () => ({ openCreate, openQuickCreate, openEdit }),
    [openCreate, openQuickCreate, openEdit],
  );

  return (
    <EditorContext.Provider value={editor}>
      {children}
      {session?.kind === "quick" && (
        <QuickCreate
          key={session.key}
          init={session.init}
          onClose={() => closeQuick("dismissed")}
          onSaved={() => closeQuick("saved")}
          onMoreOptions={moreOptions}
        />
      )}
      {session?.kind === "create" && <EventForm key={session.key} seed={session.seed} onClose={closeForm} />}
      {session?.kind === "edit" && <EventForm key={session.key} occurrence={session.occurrence} onClose={closeForm} />}
    </EditorContext.Provider>
  );
}

export function useEventEditor(): EventEditor {
  return useContext(EditorContext);
}
