export interface PublicUser {
  id: string;
  email: string;
  name: string;
  /** the current email address was confirmed through a link */
  emailVerified: boolean;
  createdAt: string;
}
