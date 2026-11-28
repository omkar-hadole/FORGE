import { applyCommand, canEnroll, command, hosted, publicKey } from '../../../lib/reminders/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){
  try{return Response.json({publicKey:publicKey(),accountRequired:hosted},{headers:{'Cache-Control':'no-store'}})}
  catch{return Response.json({error:'The server still needs its reminder keys.'},{status:503})}
}
export async function POST(request:Request){
  const origin=request.headers.get('origin');
  if(origin&&origin!==new URL(request.url).origin&&new URL(origin).host!==request.headers.get('host'))return new Response(null,{status:403});
  const token=request.headers.get('authorization')?.match(/^Bearer ([a-f\d-]{72})$/i)?.[1];
  if(!token)return new Response(null,{status:401});
  try{
    const raw=await request.text();
    if(raw.length>256000)return new Response(null,{status:413});
    const parsed=command.safeParse(JSON.parse(raw));
    if(!parsed.success)return Response.json({error:'This reminder or push subscription is unsupported.'},{status:400});
    if(parsed.data.op==='enable' && !await canEnroll(request.headers.get('x-forge-session')??''))return Response.json({error:'Sign in to FORGE to enable hosted push reminders.'},{status:401});
    await applyCommand(token,parsed.data);
    return Response.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  }catch{return Response.json({error:'Could not save reminders on the server. Check the connection and reminder setup.'},{status:503})}
}
