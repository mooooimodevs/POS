import type { Role } from "./types";

/** One-click demo sign-in. Off unless DEMO_LOGIN=1 and DEMO_PASSWORD are set on the server. */
export const demoEnabled = () => process.env.DEMO_LOGIN === "1" && Boolean(process.env.DEMO_PASSWORD);

export const demoEmail = (role: Role) => `${role}@${process.env.DEMO_EMAIL_DOMAIN ?? "takar-demo.test"}`;

export const isDemoUser = (email: string | null | undefined) =>
  demoEnabled() && Boolean(email?.endsWith(`@${process.env.DEMO_EMAIL_DOMAIN ?? "takar-demo.test"}`));
