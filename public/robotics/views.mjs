export const VIEWS = Object.freeze(['lab','build','bench','code','simulate','missions','teacher']);
export const viewFromHash = (hash) => { const v = String(hash || '').replace('#',''); return VIEWS.includes(v) ? v : 'lab'; };
export const MISSIONS = Object.freeze([
  { band:'beginner', title:'Design your own robotic pet', goal:'Choose a shape and colors, then say what your pet does.' },
  { band:'beginner', title:'Bedroom helper', goal:'List the steps a robot needs to pick up toys, in order.' },
  { band:'intermediate', title:'Ocean cleaner', goal:'Sketch a robot that collects waste and flowchart its steps.' },
  { band:'intermediate', title:'Plant waterer', goal:'Write an algorithm for watering only the plants that are dry.' },
  { band:'advanced', title:'Rescue rover', goal:'Plan which sensors it needs and what it does when each one reacts.' },
  { band:'advanced', title:'Recycling sorter', goal:'Define the rules that decide which bin each item goes into.' },
]);
