import { requireOwner, zeroSpend } from '../server/owner.js';
const engines = [
  {id:'kling',label:'Kling',description:'Default BrandNMotion cinematic provider'},
  {id:'veo',label:'Google Veo',description:'Optional cinematic provider'},
  {id:'runway',label:'Runway',description:'Optional cinematic provider'}
].map(engine=>({...engine,available:false,unavailableReason:'Zero-spend mode: external generation is disabled.'}));
export default async function handler(req,res) {
  if (!await requireOwner(req,res)) return;
  if (req.method==='GET' && !req.query?.id) return res.status(200).json({engines,paidGenerationEnabled:false});
  return zeroSpend(res);
}
