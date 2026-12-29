import { clientId, loginChallenge, sameOrigin, cookieValue, ownerFromRequest, verifyOwner, setSession, clearSession } from '../server/owner.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (req.method === 'GET') {
    const id = clientId();
    if (!id) return res.status(200).json({configured:false,authenticated:false});
    const owner = await ownerFromRequest(req);
    if (owner) return res.status(200).json({configured:true,authenticated:true,email:owner.email});
    return res.status(200).json({configured:true,authenticated:false,clientId:id,nonce:loginChallenge(res)});
  }
  if (!['POST','DELETE'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
  if (!sameOrigin(req)) return res.status(403).json({error:'Invalid request origin.'});
  if (req.method === 'DELETE') {clearSession(res); return res.status(200).json({authenticated:false});}
  const nonce = cookieValue(req,'__Host-bnm-nonce');
  const token = req.body?.credential;
  const owner = await verifyOwner(token,nonce);
  if (!owner) return res.status(403).json({error:'Only the verified BrandNMotion owner can sign in.'});
  setSession(res,token,owner);
  return res.status(200).json({authenticated:true,email:owner.email});
}
