// Where the admin area lives. Public pages never carry this address in their HTML or scripts:
// they ask here with the signed-in person's token, and only team members get the answer.
import type { APIRoute } from 'astro';
import { isAdmin, json } from '../../../lib/server';

export const prerender = false;
export const ADMIN_HOME = '/Jay-of-clay-09/';

export const POST: APIRoute = async ({ request }) => {
  // 'requests' (Ask for money) is given to everyone on the team, so it means "is a team member".
  if (!(await isAdmin(request, 'requests'))) return json({ href: null }, 403);
  return json({ href: ADMIN_HOME });
};
