// src/app/data/exercises.data.ts
import { Exercise } from '../models/exercise.model';

// ── Shared SVG body parts ─────────────────────────────────────
const HEAD  = `<circle cx="50" cy="13" r="10" fill="#5a5a8a"/>`;
const TORSO = `<rect x="38" y="25" width="24" height="38" rx="5" fill="#3a3a5c"/>`;
const LEGS  = `<line x1="47" y1="63" x2="42" y2="105" stroke="#3a3a5c" stroke-width="7" stroke-linecap="round"/>
               <line x1="53" y1="63" x2="58" y2="105" stroke="#3a3a5c" stroke-width="7" stroke-linecap="round"/>`;
const ARM_L = `<line x1="38" y1="33" x2="22" y2="62" stroke="#444" stroke-width="6" stroke-linecap="round"/>`;

function body(armSvg: string): string {
  return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">${HEAD}${TORSO}${LEGS}${ARM_L}${armSvg}</svg>`;
}

export const EXERCISES: Exercise[] = [
  // ── 1 ─────────────────────────────────────────────────────
  {
    id: 'shoulderFlexionStanding',
    name: 'Arm raise forward',
    clinicalName: 'Upright Active Shoulder Flexion / Extension',
    color: '#42a5f5',
    shortDesc: 'Improve ROM in the sagittal plane. Strengthen the anterior deltoid. Suitable for rehabilitation and general fitness.',
    goal: 'Improve sagittal-plane ROM (shoulder flexion), strengthen the anterior deltoid and supraspinatus, and improve neuromuscular control of the shoulder joint.',
    startPosition: 'Standing, feet shoulder-width apart, arm along the body, palm neutral or facing down.',
    steps: [
      'Start: arm along the body, elbow straight, shoulder neutral.',
      'Active phase: smoothly raise the straight arm forward and up in the sagittal plane to your maximum ROM or first discomfort. Tempo: ~2 seconds up.',
      'Return: slowly lower the arm back to the start position (~2 seconds down). Avoid “dropping” the arm.',
    ],
    joints: [
      'Glenohumeral joint: flexion in the sagittal plane (medial–lateral axis)',
      'Scapulothoracic articulation: upward rotation of the scapula (assistive motion)',
    ],
    romParams: [
      { param: 'Healthy adult norm', value: '160–180°' },
      { param: 'Typical average range', value: '150–165°' },
      { param: 'Minimum acceptable (early rehab)', value: '40–60°' },
      { param: 'High-risk angle (if painful)', value: '>160°' },
      { param: 'Post-op (weeks 0–4)', value: 'up to 90° AAROM' },
    ],
    dosage: [
      { profile: 'Rehab (INTEL Trial)', reps: '15', sets: '3', rest: '2 min', tempo: '2-0-2' },
      { profile: 'General fitness (REHACT)', reps: '8', sets: '2', rest: '1 min', tempo: '2-0-2' },
      { profile: 'Isometrics (acute phase)', reps: '30 s × 6 rounds', sets: '—', rest: '2 min', tempo: 'static' },
    ],
    ageNotes: [
      '18–35: Full ROM 160–180°. Progress with 1–2 kg load.',
      '35–60: Target ROM 150–165°. Start without external load.',
      '60+: Start in a supine position. Mean PKROM = 153.9 ± 28.1°.',
    ],
    feedback: [
      'If you raise too fast: "Slow down—control every degree!"',
      'If ROM is insufficient: "Great! Try lifting the arm a bit higher."',
      'If you compensate with the torso: "Keep your back steady—only the arm moves."',
      'When you hit the target: "Excellent! You reached your target range of 150°."',
    ],
    synrgyNote: '✅ The shoulder IMU tracks the flexion angle. Scapulothoracic rhythm requires an additional scapula sensor.',
    svg: body(`
      <line x1="62" y1="33" x2="62" y2="-8" stroke="#42a5f5" stroke-width="6" stroke-linecap="round"/>
      <path d="M62,33 A36,36 0 0,1 62,-8" fill="none" stroke="#42a5f5" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.6"/>
      <polygon points="62,-8 57,2 67,2" fill="#42a5f5"/>`),
  },

  // ── 2 ─────────────────────────────────────────────────────
  {
    id: 'shoulderAbduction',
    name: 'Arm raise to the side',
    clinicalName: 'Active Shoulder Abduction / Adduction',
    color: '#29b6f6',
    shortDesc: 'ROM in the frontal plane. Strengthens the supraspinatus and deltoid. Useful for assessing subacromial impingement.',
    goal: 'Increase frontal-plane ROM, strengthen supraspinatus (0–60°) and deltoid (60°+), and help assess subacromial impingement.',
    startPosition: 'Standing, arm along the body, palm facing the body or down.',
    steps: [
      'Start: arm along the body.',
      'Active phase: raise the arm out to the side in the frontal plane to your maximum ROM. Tempo: ~2 seconds up. At ~90°, turn the palm up (to reduce impingement risk).',
      'Return: smoothly lower for ~2 seconds.',
    ],
    joints: [
      'Glenohumeral joint: abduction in the frontal plane (anterior–posterior axis)',
      'Scapulothoracic: upward rotation (30–35% of total motion)',
    ],
    romParams: [
      { param: 'Healthy adult norm', value: '170–180°' },
      { param: 'Rehab starting ROM', value: '45–60° pain-free' },
      { param: 'Typical rehab improvement', value: '+20–30° in 6 weeks' },
      { param: 'Stop if painful', value: 'Do not force >120° with impingement' },
    ],
    dosage: [
      { profile: 'Rehab (RCRSP)', reps: '15', sets: '3', rest: '2 min', tempo: '2-0-2' },
      { profile: 'Fitness', reps: '10–12', sets: '3', rest: '60–90 s', tempo: '2-0-2' },
      { profile: 'Progression', reps: '+2–3/week', sets: '—', rest: '—', tempo: 'or +0.5 kg' },
    ],
    ageNotes: [
      '18–35: Full ROM 170–180°. Progress with load if appropriate.',
      '35–60: Standard protocol; monitor symmetry.',
      '60+: Start without load; stay within the pain-free range.',
    ],
    feedback: [
      '"A bit more—you’re almost at 90°!"',
      '"Don’t shrug your shoulder—keep it down."',
      '"Slower on the way down—this part matters too!"',
    ],
    synrgyNote: '✅ The shoulder IMU measures the abduction angle. Scapulothoracic rhythm requires an additional sensor.',
    svg: body(`
      <line x1="62" y1="33" x2="95" y2="33" stroke="#29b6f6" stroke-width="6" stroke-linecap="round"/>
      <path d="M62,33 A30,30 0 0,0 95,33" fill="none" stroke="#29b6f6" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.6"/>
      <polygon points="95,33 85,28 85,38" fill="#29b6f6"/>`),
  },

  // ── 3 ─────────────────────────────────────────────────────
  {
    id: 'externalRotation0',
    name: 'External rotation (elbow at side)',
    clinicalName: 'External Rotation with Elbow at Side',
    color: '#ef6c00',
    shortDesc: 'Isolated strengthening of infraspinatus and teres minor. A key exercise for rotator cuff rehab.',
    goal: 'Isolated strengthening of infraspinatus and teres minor—an essential rotator cuff rehabilitation exercise.',
    startPosition: 'Standing or sitting, elbow bent to 90° and tucked to the body. Hold a resistance band or light dumbbell.',
    steps: [
      'Start: forearm parallel to the floor, elbow tucked—neutral position.',
      'Active phase: rotate the forearm outward (shoulder external rotation) while keeping the elbow still. Stop before pain/tension.',
      'Return: smoothly return to the start position.',
    ],
    joints: [
      'Glenohumeral joint: external rotation (long axis of the humerus, transverse plane)',
    ],
    romParams: [
      { param: 'Norm', value: '80–90°' },
      { param: 'NASM norm', value: '90°' },
      { param: 'Early rehab (rotator cuff)', value: '20–30° pain-free' },
      { param: 'Caution with instability', value: 'Not >60° in early rehab' },
    ],
    dosage: [
      { profile: 'INTEL Trial', reps: '15', sets: '3', rest: '2 min', tempo: '2-0-2' },
      { profile: 'Isometrics (acute phase)', reps: '30 s × 6', sets: '—', rest: '2 min', tempo: 'static' },
      { profile: 'Fitness maintenance', reps: '12–15', sets: '3', rest: '60 s', tempo: '2-1-2' },
    ],
    ageNotes: [
      '60+: Reduce the moment/load; start without a band; ROM 20–30°.',
      '35–60: Standard protocol. Side-to-side difference >20° is a caution sign.',
      '18–35: Full ROM 80–90° with a band or dumbbell.',
    ],
    feedback: [
      '"Keep your elbow tucked—it should not move!"',
      '"You reached 45°—continue toward your maximum."',
      '"Symmetry check: the right side shows a smaller angle."',
    ],
    synrgyNote: '✅ Combining shoulder + forearm sensors enables rotation-angle calculation via relative quaternion. One of the most accurate SYNRGY tests.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${HEAD}${TORSO}${LEGS}${ARM_L}
      <!-- Elbow at side, forearm rotating out -->
      <line x1="62" y1="33" x2="62" y2="55" stroke="#aaa" stroke-width="6" stroke-linecap="round"/>
      <line x1="62" y1="55" x2="88" y2="55" stroke="#ef6c00" stroke-width="6" stroke-linecap="round"/>
      <path d="M62,55 A26,26 0 0,0 88,55" fill="none" stroke="#ef6c00" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.7"/>
      <polygon points="88,55 78,50 78,60" fill="#ef6c00"/>
    </svg>`,
  },

  // ── 4 ─────────────────────────────────────────────────────
  {
    id: 'externalRotation90',
    name: 'External rotation (elbow up)',
    clinicalName: 'External Rotation at 90° of Abduction',
    color: '#ffa726',
    shortDesc: 'Shoulder external rotation with the arm abducted. Important for RCRSP and post-operative shoulder rehab.',
    goal: 'Strengthen infraspinatus and teres minor in a functional position at 90° shoulder abduction.',
    startPosition: 'Standing or lying down, shoulder abducted to 90°, elbow bent 90°, forearm horizontal.',
    steps: [
      'Start: shoulder at 90° abduction, elbow flexed 90°, forearm pointing down (or horizontal, depending on setup).',
      'Active phase: rotate the forearm upward (external rotation) until it becomes vertical.',
      'Return: slowly lower the forearm back.',
    ],
    joints: [
      'Glenohumeral joint: external rotation at 90° abduction',
    ],
    romParams: [
      { param: 'Norm', value: '80–90°' },
      { param: 'Rehab progression', value: '+15–25° in 6 weeks (RCRSP)' },
    ],
    dosage: [
      { profile: 'Rehab', reps: '15', sets: '3', rest: '2 min', tempo: '2-0-2' },
      { profile: 'Fitness', reps: '12', sets: '3', rest: '60 s', tempo: '2-1-2' },
    ],
    ageNotes: [
      '18–35: Full ROM with a band. Progress with load if appropriate.',
      '35–60: Standard protocol; monitor pain.',
      '60+: Start without load; limited ROM is OK.',
    ],
    feedback: [
      '"Arm at 90°—check your elbow position."',
      '"More range—lift the forearm higher."',
      '"Hold for 1 second at the top."',
    ],
    synrgyNote: '✅ Shoulder + forearm IMUs enable accurate RotEx measurement at 90° abduction.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${HEAD}${TORSO}${LEGS}${ARM_L}
      <!-- Arm at 90° abduction, forearm pointing up -->
      <line x1="62" y1="33" x2="88" y2="33" stroke="#aaa" stroke-width="6" stroke-linecap="round"/>
      <line x1="88" y1="33" x2="88" y2="5"  stroke="#ffa726" stroke-width="6" stroke-linecap="round"/>
      <path d="M88,33 A28,28 0 0,0 88,5" fill="none" stroke="#ffa726" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.7"/>
      <polygon points="88,5 83,15 93,15" fill="#ffa726"/>
    </svg>`,
  },

  // ── 5 ─────────────────────────────────────────────────────
  {
    id: 'scaption',
    name: 'Scaption (scapular plane raise)',
    clinicalName: 'Shoulder Elevation in Scapular Plane (Scaption)',
    color: '#ab47bc',
    shortDesc: 'An optimal movement for the supraspinatus. Lower impingement risk compared to strict abduction.',
    goal: 'Load the supraspinatus and anterior/middle deltoid with minimal risk of subacromial impingement.',
    startPosition: 'Standing, raise the arm forward-and-out at ~30–45° relative to the frontal plane. Thumb up (ER) or neutral.',
    steps: [
      'Start: arm along the body, thumb up.',
      'Active phase: raise the arm forward-and-out (about 45° between sagittal and frontal planes) to your maximum ROM.',
      'Return: smoothly lower for ~2 seconds.',
    ],
    joints: [
      'Glenohumeral joint: elevation in the scapular plane',
      'Scapulothoracic: upward rotation of the scapula',
    ],
    romParams: [
      { param: 'Norm', value: '150–170°' },
      { param: 'Rehab start', value: '30–60°' },
    ],
    dosage: [
      { profile: 'Rehab', reps: '15', sets: '3', rest: '2 min', tempo: '2-0-2' },
      { profile: 'Fitness (progression)', reps: '12', sets: '3', rest: '60 s', tempo: 'band → 0.5–1 kg' },
    ],
    ageNotes: [
      '18–35: Full ROM; progress with load.',
      '35–60: Start without load. Target ROM 140–155°.',
      '60+: Be cautious; start with a smaller ROM.',
    ],
    feedback: [
      '"Thumb up helps reduce impingement risk."',
      '"Move between forward and sideways—in the scapular plane."',
      '"Lower slowly—don’t drop the arm."',
    ],
    synrgyNote: '✅ The shoulder IMU measures the combined angle (flexion + abduction).',
    svg: body(`
      <line x1="62" y1="33" x2="85" y2="2" stroke="#ab47bc" stroke-width="6" stroke-linecap="round"/>
      <path d="M62,33 A36,36 0 0,1 85,2" fill="none" stroke="#ab47bc" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.6"/>
      <polygon points="85,2 78,12 88,10" fill="#ab47bc"/>`),
  },

  // ── 6 ─────────────────────────────────────────────────────
  {
    id: 'elbowFlexExt',
    name: 'Elbow flexion/extension',
    clinicalName: 'Active Elbow Flexion / Extension',
    color: '#26a69a',
    shortDesc: 'A primary elbow-joint movement. Restores functional ROM after injury, surgery, or prolonged immobilization.',
    goal: 'Restore and maintain functional elbow ROM (30–130° for daily activities) and strengthen the biceps brachii and triceps brachii.',
    startPosition: 'Standing or sitting, upper arm along the body, arm fully extended (0°).',
    steps: [
      'Start: arm extended along the body, palm facing forward (supination).',
      'Active phase: bend the elbow, bringing the hand toward the shoulder. Tempo: ~2 seconds.',
      'Pause at the top: 1 second.',
      'Return: fully extend the arm over ~2 seconds.',
    ],
    joints: [
      'Elbow joint: flexion/extension',
      'Proximal and distal radioulnar joints: stabilization',
    ],
    romParams: [
      { param: 'Flexion norm', value: '140–150°' },
      { param: 'Extension norm', value: '0° (−5° hyperextension in some women)' },
      { param: 'Functional minimum', value: '30–130° (daily activities)' },
    ],
    dosage: [
      { profile: 'REHACT protocol', reps: '8', sets: '2', rest: '90 s', tempo: '2-0-2' },
      { profile: 'Fitness', reps: '12–15', sets: '3', rest: '60 s', tempo: '2-1-2' },
    ],
    ageNotes: [
      '18–35: Full ROM 0–145°. Dumbbells may be used.',
      '35–60: Emphasize full extension.',
      '60+: Start without load; target ROM 30–120°.',
    ],
    feedback: [
      '"Fully extend the arm—don’t stop at 30°."',
      '"Keep the elbow close to the body during the lift."',
      '"Great! You reached 120°—keep going!"',
    ],
    synrgyNote: '✅ Relative shoulder/forearm quaternion provides accurate elbow flexion angle measurement.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${HEAD}${TORSO}${LEGS}${ARM_L}
      <!-- Elbow flexed at ~90° -->
      <line x1="62" y1="33" x2="62" y2="62" stroke="#aaa" stroke-width="6" stroke-linecap="round"/>
      <line x1="62" y1="62" x2="85" y2="45" stroke="#26a69a" stroke-width="6" stroke-linecap="round"/>
      <path d="M62,33 A38,38 0 0,0 62,62 A10,10 0 0,0 85,45" fill="none" stroke="#26a69a" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.6"/>
    </svg>`,
  },

  // ── 7 ─────────────────────────────────────────────────────
  {
    id: 'forearmSupPro',
    name: 'Forearm rotation',
    clinicalName: 'Forearm Supination / Pronation',
    color: '#ec407a',
    shortDesc: 'Restores rotational forearm motion. Critical for daily tasks—turning a key, opening lids.',
    goal: 'Restore and maintain rotational forearm ROM (supination/pronation) and strengthen the supinator and pronator muscles.',
    startPosition: 'Standing or sitting, elbow bent 90° and tucked to the body. Hand in neutral position (thumb up).',
    steps: [
      'Start: neutral—thumb up.',
      'Supination: rotate the forearm so the palm faces up. Tempo ~2 s.',
      'Pronation: rotate the other way so the palm faces down. Tempo ~2 s.',
      'Return to neutral after each rep.',
    ],
    joints: [
      'Proximal and distal radioulnar joints: rotation',
      'Elbow joint: stabilization at 90°',
    ],
    romParams: [
      { param: 'Supination norm', value: '80–90°' },
      { param: 'Pronation norm', value: '80–90°' },
    ],
    dosage: [
      { profile: 'Rehab', reps: '15', sets: '3', rest: '90 s', tempo: '2-0-2' },
      { profile: 'Prevention (office)', reps: '20', sets: '2', rest: '60 s', tempo: '1-0-1' },
    ],
    ageNotes: [
      '18–35: Full ROM 80–90° both directions.',
      '35–60: Monitor side-to-side symmetry.',
      '60+: Start with limited ROM and increase gradually.',
    ],
    feedback: [
      '"Rotate smoothly—palm all the way up and down."',
      '"Keep the elbow still—only the forearm moves."',
      '"Good! You reached 70°—a bit more to the norm."',
    ],
    synrgyNote: '✅ The forearm IMU captures rotation around the long axis.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${HEAD}${TORSO}${LEGS}${ARM_L}
      <!-- Forearm horizontal, showing rotation -->
      <line x1="62" y1="33" x2="62" y2="58" stroke="#aaa" stroke-width="6" stroke-linecap="round"/>
      <line x1="40" y1="58" x2="84" y2="58" stroke="#ec407a" stroke-width="5" stroke-linecap="round"/>
      <path d="M50,48 A14,14 0 0,1 74,68" fill="none" stroke="#ec407a" stroke-width="2" stroke-dasharray="3,2"/>
      <polygon points="74,68 65,63 68,74" fill="#ec407a"/>
    </svg>`,
  },

  // ── 8 ─────────────────────────────────────────────────────
  {
    id: 'wristFlexExt',
    name: 'Wrist flexion/extension',
    clinicalName: 'Active Wrist Flexion / Extension',
    color: '#66bb6a',
    shortDesc: 'Restores wrist motion after injury. Helps prevent office-related strain and carpal tunnel symptoms.',
    goal: 'Restore wrist ROM, strengthen wrist flexors/extensors, and help prevent carpal tunnel syndrome.',
    startPosition: 'Sitting, forearm supported on an armrest or thigh, hand hanging freely over the edge. Fingers relaxed.',
    steps: [
      'Start: wrist in a neutral position.',
      'Flexion: bend the wrist downward to your maximum. Tempo ~2 s.',
      'Return to neutral.',
      'Extension: bend the wrist upward to your maximum. Tempo ~2 s.',
      'Return to neutral.',
    ],
    joints: [
      'Radiocarpal joint: flexion/extension',
      'Midcarpal joint: accessory motion',
    ],
    romParams: [
      { param: 'Flexion norm', value: '60–80°' },
      { param: 'Extension norm', value: '60–80°' },
    ],
    dosage: [
      { profile: 'Rehab', reps: '15', sets: '2–3', rest: '60 s', tempo: '2-0-2' },
      { profile: 'Office prevention', reps: '20', sets: '2', rest: '30 s', tempo: '1-0-1' },
    ],
    ageNotes: [
      '18–35: Full ROM. Progress with a light dumbbell.',
      '35–60: Standard protocol. Monitor symmetry.',
      '60+: No external load; increase ROM gradually.',
    ],
    feedback: [
      '"Go slow—control movement in both directions."',
      '"Keep fingers relaxed—only the wrist moves."',
      '"Excellent—full range in both directions!"',
    ],
    synrgyNote: '✅ The forearm IMU measures the wrist flexion/extension angle.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      ${HEAD}${TORSO}${LEGS}${ARM_L}
      <!-- Forearm pointing right, wrist bending -->
      <line x1="62" y1="33" x2="62" y2="58" stroke="#aaa" stroke-width="6" stroke-linecap="round"/>
      <line x1="40" y1="58" x2="80" y2="58" stroke="#aaa" stroke-width="5" stroke-linecap="round"/>
      <path d="M80,58 L88,45" stroke="#66bb6a" stroke-width="4" stroke-linecap="round"/>
      <path d="M80,58 L88,71" stroke="#66bb6a" stroke-width="4" stroke-linecap="round"/>
      <polygon points="88,45 83,54 90,56" fill="#66bb6a"/>
      <polygon points="88,71 83,62 90,60" fill="#66bb6a"/>
    </svg>`,
  },

  // ── 9 — Wall Angel ────────────────────────────────────────
  {
    id: 'wallAngel',
    name: 'Wall slide (Wall Angel)',
    clinicalName: 'Wall Angel / Scapular Wall Slide',
    color: '#78909c',
    shortDesc: 'A postural exercise to address kyphosis and strengthen lower trapezius. Restores scapulothoracic rhythm and improves posture.',
    goal: 'Strengthen lower/middle trapezius and serratus anterior, improve thoracic mobility, correct rounded shoulders, and normalize scapulothoracic rhythm.',
    startPosition: 'Standing or sitting with your back against a wall. Low back, upper back, and the back of the head touch the wall. Raise arms to 90° ("W" pose): elbows bent 90°, backs of hands against the wall.',
    steps: [
      'Start (W): press low back, shoulder blades, and head into the wall. Elbows at shoulder level, 90° angles. Ensure the low back does not lift off the wall.',
      'Slide up (Y): slowly slide hands upward on the wall, extending overhead. Maintain contact with the wall—hands and low back. Tempo: ~3 seconds up.',
      'Pause at the top (Y): hold for 1–2 seconds. If the low back lifts off the wall, stop slightly lower.',
      'Return down (W): slowly slide back to the start position (~3 seconds down). Keep hands on the wall.',
    ],
    joints: [
      'Scapulothoracic articulation: depression → upward rotation → scapular retraction',
      'Glenohumeral joint: flexion + external rotation',
      'Thoracic spine: extension (mobilization)',
      'Cervical spine: neutral alignment (active lengthening)',
    ],
    romParams: [
      { param: 'Target shoulder ROM (final)', value: 'Full extension ~160–180°' },
      { param: 'Starting ROM (beginners)', value: 'Up to 120° without losing wall contact' },
      { param: 'Elbow angle (start pose)', value: '90°' },
      { param: 'ROM progression', value: '+10–15° per week with regular practice' },
    ],
    dosage: [
      { profile: 'Rehab / posture correction', reps: '10', sets: '3', rest: '60 s', tempo: '3-2-3' },
      { profile: 'Prevention (office)', reps: '15', sets: '2', rest: '30 s', tempo: '2-1-2' },
      { profile: 'Progression (with band)', reps: '10', sets: '3', rest: '60 s', tempo: '3-2-3' },
    ],
    ageNotes: [
      '18–35: Full slide from W to Y. Optionally use a light band around the wrists.',
      '35–60: Limit ROM if there is kyphosis/stiffness—do not force above 120° initially.',
      '60+: Perform seated. Focus on scapular retraction rather than maximal overhead range. A cushion behind the back may help.',
    ],
    feedback: [
      '"Keep your low back on the wall—this is the most important part!"',
      '"Slower on the way down—slide, don’t drop."',
      '"Pull the shoulder blades down and toward the center as you go up."',
      '"Don’t jut the chin forward—keep the head against the wall."',
      '"You already reached 130°—excellent mobility!"',
    ],
    synrgyNote: '⚠️ Partial support: the shoulder IMU tracks flexion angle. Scapulothoracic kinematics are not measured without a scapula sensor. Suitable for basic ROM tracking.',
    svg: `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg">
      <!-- Wall -->
      <rect x="72" y="0" width="6" height="120" fill="#2a2a3a" rx="2"/>
      ${HEAD}${TORSO}${LEGS}
      <!-- Left arm (W pose) -->
      <line x1="38" y1="33" x2="22" y2="44" stroke="#78909c" stroke-width="6" stroke-linecap="round"/>
      <line x1="22" y1="44" x2="22" y2="60" stroke="#78909c" stroke-width="5" stroke-linecap="round"/>
      <!-- Right arm sliding up (Y pose) -->
      <line x1="62" y1="33" x2="72" y2="15" stroke="#78909c" stroke-width="6" stroke-linecap="round"/>
      <!-- Arrow showing direction up -->
      <path d="M67,44 L67,10" fill="none" stroke="#78909c" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.7"/>
      <polygon points="67,10 63,20 71,20" fill="#78909c"/>
    </svg>`,
  },
];
