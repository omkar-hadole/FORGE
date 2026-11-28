import { dispatch,validDispatch } from '../../../../lib/reminders/server';
export async function POST(request:Request){
  if(!validDispatch(request))return new Response(null,{status:401});
  await dispatch();
  return Response.json({ok:true});
}
