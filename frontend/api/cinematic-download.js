import { requireOwner, zeroSpend } from '../server/owner.js';
export default async function handler(req,res) {
  if (!await requireOwner(req,res)) return;
  return zeroSpend(res);
}
