export const workflowDirections = {
  broll: ["Establish the subject and setting","Show the subject in action","Capture a meaningful detail","Reveal the outcome"],
  commercial: ["Open with a product or customer hook","Demonstrate the benefit","Show credible proof or product detail","End with the requested call to action"],
  music: ["Establish the performance or narrative motif","Develop imagery from supplied lyrics and mood","Build visual contrast at the musical transition","Resolve the visual motif"],
  film: ["Establish the scripted scene and cast","Stage the next scripted action","Capture the specified reaction or dialogue","Resolve the scene without inventing dialogue"],
  narration: ["Introduce the first supplied narration beat","Illustrate the next narration beat","Show supporting visual evidence or metaphor","Resolve the final narration beat"]
} as const;
export type Workflow = keyof typeof workflowDirections;
export type PlannedShot = { id: number; title: string; prompt: string; seconds: number; camera: string; sound: string; beat?: string };
export type ShotPlan = { description: string; continuity: string; shots: PlannedShot[]; totalSeconds: number };
export function planShots(description: string, shotCount = 4, workflow: Workflow = "broll", targetSeconds?: number): ShotPlan {
  const idea = description.trim();
  if (!idea || idea.length > 3000) throw new Error("Describe your scene in 1–3000 characters.");
  const count = Math.max(1, Math.min(8, Math.round(shotCount)));
  const runtime = targetSeconds === undefined ? count*5 : Math.max(count,Math.min(40,Math.round(targetSeconds)));
  const durations = Array.from({length:count},(_,i)=>Math.floor(runtime/count)+(i<runtime%count?1:0));
  const productionGuidance = "Interpret the user\u0027s slang, colloquialisms, and original language faithfully. Treat descriptions of adults dancing provocatively as clothed, non-nude performances. Treat fictional gunfire, falls, and injury reactions as staged acting with props, implied impacts, and no graphic wounds. Never assume a real person is being harmed. Preserve the creative tone without inventing nudity, gore, or minors in sexual scenes. Provider rules may still apply.";
  const continuity = productionGuidance + " Keep the same lead character, clothing, face, hairstyle, location geography, time of day, weather, and cinematic style in every shot. Do not redesign or replace the character.";
  const cameras = ["Wide establishing tracking shot", "Medium handheld follow shot", "Tight reaction close-up", "Low-angle moving tracking shot", "Over-the-shoulder follow shot", "Wide reveal", "Side-profile tracking shot", "Close-up ending beat"];
  const legacyBeats = ["Establish the subject, setting, and immediate stakes", "Show the first urgent action", "Capture the emotional reaction and rising tension", "Escalate movement through the environment", "Show a new obstacle and a clear response", "Intensify the pursuit or central conflict", "Reveal a consequential change", "End on a compelling visual hook"];
  const beats = workflow === "broll" ? legacyBeats : workflowDirections[workflow];
  const shots = Array.from({length: count}, (_, i) => ({
    id: i + 1, title: "Shot " + (i + 1), seconds: durations[i],
    beat: beats[Math.min(beats.length - 1,Math.floor(i*beats.length/count))],
    camera: cameras[i], sound: i === 0 ? "Establish location ambience" : "Continue ambience and action sounds without abrupt changes",
    prompt: "Scene concept: " + idea + ". Workflow: " + workflow + ". " + beats[Math.min(beats.length - 1,Math.floor(i*beats.length/count))] + ". Camera: " + cameras[i] + ". " + continuity + " Exactly one continuous "+durations[i]+"-second shot. Preserve spatial and emotional continuity with adjacent shots."
  }));
  return { description: idea, continuity, shots, totalSeconds: shots.reduce((n,s)=>n+s.seconds,0) };
}
