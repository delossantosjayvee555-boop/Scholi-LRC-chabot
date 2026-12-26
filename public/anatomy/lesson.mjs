// Each chapter has a short definition, the original study note and a connection.
// Order follows a process or a chain of joints instead of the mesh storage order.
import {guide, systems} from './guide.mjs';
export const chapters={
  breathing:'diaphragm trachea bronchi rightlung leftlung',
  skeleton:'skull jaw hyoid spine discs sacrum ribs cartilage sternum clavicle scapula humerus ulna radius hand pelvis femur patella tibia fibula foot',
  circulation:'venae rightatrium ventricles leftatrium aorta',
  digestion:'esophagus stomach liver small colon',
  urinary:'kidneys ureters bladder'
};
for(const key of Object.keys(chapters))chapters[key]=chapters[key].split(' ');
const notes={
  diaphragm:['The main muscle of breathing.','Watch the space under the lungs. As it increases, pressure in the lungs falls and air enters through the windpipe.'],
  trachea:['A flexible airway in the neck and chest.','Follow the split at the lower end. Air can now reach both lungs, even though it entered through a single tube.'],
  bronchi:['The first two branches of the windpipe.','Imagine a tree turned upside down. Its many smaller branches distribute air across a large area for gas exchange.'],
  rightlung:['The larger of the two lungs.','Blood arriving from the right side of the heart picks up oxygen here and in the other lung.'],
  leftlung:['A gas exchange organ beside the heart.','Oxygen-rich blood from both lungs travels through the pulmonary veins to the left atrium.'],
  skull:['A bony case around the brain.','The skull rests on the first neck vertebra. The joint between them lets you nod.'],
  jaw:['The movable lower part of the jaw.','Feel just in front of your ears as you open your mouth. The two joints there guide the jaw as it moves.'],
  hyoid:['A U-shaped anchor beneath the jaw.','Muscles suspend it between the jaw and the voice box. Its upward movement helps protect the airway during swallowing.'],
  spine:['A flexible column of individual bones.','The vertebrae pass weight down toward the sacrum, while nerves branch out between neighboring bones.'],
  discs:['Cushions with a tough outer ring and soft center.','Think of landing after a small jump. These cushions help distribute that load across the spine.'],
  sacrum:['The triangular base of the spine.','At its sides, two joints connect it to the hip bones. This is where weight passes from the trunk toward the legs.'],
  ribs:['The curved framework of the chest.','Watch the front of the cage rise. The ribs pivot at the spine as muscles between the ribs help expand the chest.'],
  cartilage:['Flexible tissue at the front of the rib cage.','As the chest widens, the cartilage bends. That flexibility lets the ribs move while staying attached.'],
  sternum:['The flat bone down the middle of the chest.','Watch it lift as the ribs rise. This increases the distance from the front of the chest to the spine.'],
  clavicle:['Two slender struts above the ribs.','When you push a door, force travels from the arm through the shoulder blade and collarbone to the chest.'],
  scapula:['Moving platforms for the shoulders.','When you reach overhead, the shoulder blade turns so the socket can follow the upper arm.'],
  humerus:['The long bone of the upper arm.','Watch the lower end. It forms a hinge with the ulna, allowing the hand to approach the shoulder.'],
  radius:['One of the two bones between elbow and wrist.','As the elbow bends, the radius moves with the ulna. At the wrist, it carries much of the load from the hand.'],
  ulna:['The main hinge bone of the forearm.','Look at its curved upper end. It wraps around the lower end of the humerus and guides the forearm as it bends.'],
  hand:['A linked set of bones for precise movement.','The forearm brings the hand into position. Tendons from the forearm then help bend and straighten the fingers.'],
  pelvis:['A pair of bones around the base of the trunk.','Each deep socket supports the rounded head of a femur. This arrangement combines stability with movement in several directions.'],
  femur:['The long bone between the hip and knee.','At the knee, its rounded lower ends meet the tibia. Watch how the shin moves beneath them.'],
  patella:['A small bone within the knee’s extensor mechanism.','It slides along a groove in the femur and holds the tendon away from the joint, improving the leverage of the thigh muscles.'],
  tibia:['The larger bone of the lower leg.','Follow the line from the knee to the ankle. It transfers load from the thigh to the foot during standing.'],
  fibula:['A narrow bone beside the tibia.','Its lower end forms the bump on the outside of your ankle. Together the two leg bones hold the ankle in alignment.'],
  foot:['The body’s base of support.','As you take a step, pressure shifts from the heel toward the front of the foot. The arches help spread that load.'],
  venae:['The two main return routes from the body.','Follow the two blue paths toward the heart. They meet at the right atrium, ready for the next trip to the lungs.'],
  rightatrium:['The heart’s receiving chamber on the right.','The tricuspid valve opens to let blood enter the right ventricle. It closes as the ventricle squeezes, preventing backflow.'],
  ventricles:['The muscle surrounding the main pumping chambers.','Watch both chambers contract together. The left wall is thicker because it must generate enough pressure to supply the whole body.'],
  leftatrium:['The receiving chamber on the left.','The mitral valve directs blood into the left ventricle. On the next squeeze, blood leaves through the aorta.'],
  aorta:['The main artery leaving the heart.','Its elastic wall stretches with each beat and springs back between beats. This helps keep blood moving as the heart refills.'],
  esophagus:['A muscular tube behind the windpipe.','A ring of muscle at the lower end relaxes to let food into the stomach, then closes to help keep acid down.'],
  stomach:['A stretchable chamber below the diaphragm.','A muscular gate at its outlet controls how quickly the mixture enters the first part of the small intestine.'],
  liver:['A large organ above the intestines.','Follow the separate bile pathway. Bile reaches the small intestine through ducts, where it helps break fat into smaller droplets. Food stays in the digestive tract.'],
  small:['The main site of nutrient absorption.','Tiny projections called villi line the inside. Many absorbed nutrients enter blood vessels that lead to the liver.'],
  colon:['The broad tube surrounding the small intestine.','Follow the path up, across and down. As water returns to the body, the remaining material becomes more solid and moves toward the rectum.'],
  kidneys:['A pair of filters at the back of the abdomen.','Inside each kidney, tiny filters and tubes recover substances the body needs. The remaining fluid drains toward the ureter.'],
  ureters:['Two muscular tubes, one from each kidney.','Follow each pulse toward the bladder. These contractions keep urine moving even when you are lying down.'],
  bladder:['A reservoir low in the pelvis.','As it fills, stretch signals travel to the nervous system. Emptying requires the bladder muscle to contract while the outlet relaxes.']
};
export function lesson(system,id){
  if(!id)return [systems[system][1],systems[system][2]];
  const [label,action]=guide[id], [meaning,link]=notes[id];
  return [label+'. '+meaning,action,link];
}
