// OpenAI-compatible SSE. Only visible content is eligible for a preview.
export async function readCompletion(response,onText){
  const decoder=new TextDecoder();
  let pending='',text='',finished=false;
  for await(const chunk of response.body){
    pending+=decoder.decode(chunk,{stream:true});
    const lines=pending.split(/\r?\n/);
    pending=lines.pop();
    if(pending.length>100000)throw Object.assign(Error('Provider event too large'),{status:502});
    for(const line of lines){
      if(!line.startsWith('data:'))continue;
      const data=line.slice(5).trim();
      if(data==='[DONE]'){finished=true;break;}
      const event=JSON.parse(data);
      if(event.error)throw Object.assign(Error('Provider stream failed'),{status:502});
      const delta=event.choices?.[0]?.delta?.content;
      if(typeof delta==='string'){
        text+=delta;
        if(text.length>50000)throw Object.assign(Error('Response too large'),{status:502});
        onText(text);
      }
    }
    if(finished)break;
  }
  if(!finished||!text.trim())throw Object.assign(Error('Incomplete completion'),{status:502});
  return text.trim();
}
