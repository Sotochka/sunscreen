export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  DEV_AUTH?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  OWNER_EMAIL?: string;
};
type Identity = {
  issuer: string;
  subject: string;
  email: string;
  owner: boolean;
};
export type Env = {
  Bindings: Bindings;
  Variables: { household: string; identity: Identity; development: boolean };
};
