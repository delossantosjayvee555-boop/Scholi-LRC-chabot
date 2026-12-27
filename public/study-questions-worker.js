'use strict';
importScripts('/study-engine.js?v=2');
onmessage=({data:{sentences,settings}})=>{
 postMessage(SE.questions(sentences,settings));
};
