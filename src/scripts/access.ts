// Who is signed in to the admin area, and what they may open.
import { supabase, fillAdminLinks } from './chat';
import { ensureTwoStep } from './signin';
import { sections, classSection, LEARN_SECTIONS, type SectionId } from '../data/admin';

export type Access = { name: string; email: string; role: 'owner' | 'staff'; owner: boolean; sections: SectionId[]; branches: string[]; unit: string; mfa?: 'on' | 'off' };

let cached: Promise<Access | null> | null = null;
/** The signed-in team member's access, or null (not signed in / not on the team). */
export function myAccess(fresh = false): Promise<Access | null> {
  if (!cached || fresh) {
    cached = (async () => {
      const sb = supabase();
      if (!sb) return null;
      const { data: s } = await sb.auth.getSession();
      if (!s.session) return null;
      let { data, error } = await sb.rpc('my_access');
      // Signed in (e.g. from a password-reset link) but the two-step code hasn't been entered in this
      // browser yet: ask for it now instead of saying "not on the team".
      if (data?.mfa === 'verify' && (await ensureTwoStep())) ({ data, error } = await sb.rpc('my_access'));
      // Locked after wrong passwords, or two-step code still not entered: no access for now.
      if (data && (data.locked || data.mfa === 'verify')) return null;
      if (error || !data) {
        // Before the roles setup has been run, fall back to the old "admin = everything" check.
        if (error && (await sb.rpc('is_chat_admin')).data) return { name: '', email: s.session.user.email ?? '', role: 'owner', owner: true, sections: sections.map((x) => x.id), branches: [], unit: '' };
        return null;
      }
      return data as Access;
    })();
  }
  return cached;
}

/** 'learning' = teaches at least one class (or has the old all-classes access). */
export const can = (a: Access | null, section: SectionId) =>
  !!a && (a.owner || section === 'requests' || section === 'forms' || a.sections.includes(section) || (section === 'learning' && a.sections.some((s) => LEARN_SECTIONS.includes(s))) || (LEARN_SECTIONS.includes(section) && a.sections.includes('learning')));
/** May look after this class (slug like 'school-of-ministry')? */
export const teaches = (a: Access | null, course: string) => can(a, classSection[course] ?? 'learning');

/** Branches this person may record for ([] → all). */
export const myBranches = (a: Access | null, all: readonly { id: string }[]) =>
  !a ? [] : a.owner || !a.branches.length ? all.map((b) => b.id) : a.branches;

/** True when the signed-in person may use this section. Otherwise shows a friendly note on the page. */
export async function canUse(section: SectionId) {
  const a = await myAccess();
  if (can(a, section)) return true;
  const sb = supabase();
  const { data } = (await sb?.auth.getSession()) ?? { data: { session: null } };
  if (data.session) showDenied(section);
  return false;
}

export function showDenied(section: SectionId) {
  if (document.querySelector('.ds-denied')) return;
  const title = sections.find((s) => s.id === section)?.title ?? 'this tool';
  const box = document.createElement('div');
  box.className = 'ds-denied';
  box.innerHTML = `<strong>Your account doesn’t have access to ${title}.</strong> Ask the church office to add it for you. <a data-admin-home hidden>← Admin home</a> <button type="button">Sign out</button>`;
  box.setAttribute('style', 'margin:1.5rem auto;max-width:44rem;padding:1rem 1.25rem;border-radius:14px;background:#fff1e6;color:#7a3d00;display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;font-size:.95rem');
  box.querySelector('button')!.setAttribute('style', 'border:0;background:#7a3d00;color:#fff;border-radius:999px;padding:.35rem .9rem;font:inherit;cursor:pointer');
  box.querySelector('button')!.addEventListener('click', async () => { await supabase()?.auth.signOut(); location.reload(); });
  (document.querySelector('main') ?? document.body).prepend(box);
  void fillAdminLinks(box);
  document.querySelectorAll<HTMLElement>('[data-tool], [data-login], [data-tools]').forEach((el) => (el.hidden = true));
}
