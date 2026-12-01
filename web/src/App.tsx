import { ChangePasswordDialog } from "./account/ChangePassword";
import { AuthGate } from "./auth/AuthGate";
import { EventEditorProvider } from "./event/EventEditor";
import { AppShell } from "./layout/AppShell";

export function App() {
  return (
    <AuthGate>
      <EventEditorProvider>
        <AppShell />
      </EventEditorProvider>
      <ChangePasswordDialog />
    </AuthGate>
  );
}
