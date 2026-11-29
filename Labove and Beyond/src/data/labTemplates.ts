// Curriculum-Aligned Physics Lab Worksheets & Guided Inquiry Templates
// Designed for AP Physics 1, AP Physics C: Mechanics, Honors Physics, and Introductory Mechanics

export interface LabQuestion {
  id: string;
  category: 'hypothesis' | 'calibration' | 'data-analysis' | 'calculation' | 'error-analysis' | 'conclusion';
  prompt: string;
  hint?: string;
  defaultAnswer?: string;
  expectedValue?: number;
  unit?: string;
  tolerancePercent?: number;
}

export interface LabWorksheetTemplate {
  id: string;
  matchingSampleIds: string[];
  category: string;
  title: string;
  course: string;
  objectives: string[];
  theorySummary: string;
  relevantFormulas: string[];
  recommendedGraph: {
    yVariable: string;
    regressionType: 'linear' | 'quadratic' | 'sine' | 'exponential' | 'none';
  };
  questions: LabQuestion[];
}

const HONORS_QUESTIONS = (
  phenomenon: string,
  measurement: string,
  calculation: string,
  error: string
): LabQuestion[] => [
  {
    id: 'q-hypothesis',
    category: 'hypothesis',
    prompt: `1. Hypothesis: Predict the mathematical and physical relationship expected for this ${phenomenon} experiment.`,
  },
  {
    id: 'q-protocol',
    category: 'calibration',
    prompt: `2. Setup and Calibration: Describe the apparatus, identify the reference scale or instrument in the video, and explain how you will record ${measurement}.`,
  },
  {
    id: 'q-data',
    category: 'data-analysis',
    prompt: `3. Data Analysis: Enter your measured values, create the recommended graph, and describe the trend or curve fit.`,
  },
  {
    id: 'q-calculation',
    category: 'calculation',
    prompt: `4. Calculation: ${calculation}`,
  },
  {
    id: 'q-error',
    category: 'error-analysis',
    prompt: `5. Error Analysis: ${error}`,
  },
  {
    id: 'q-conclusion',
    category: 'conclusion',
    prompt: `6. Conclusion: State whether your experimental evidence supports the physical model for ${phenomenon}, citing specific quantitative values from your graph and calculation.`,
  },
];

const HONORS_TEMPLATE_SPECS = [
  {
    id: 'honors-sound-standing-waves',
    sampleId: 'honors-standing-air-column',
    category: 'Honors Physics / Sound Waves',
    title: 'Honors Lab: Standing Waves in an Air Column',
    objective: 'Determine wavelength $\\lambda$, harmonic number $n$, and the speed of sound from node or antinode spacing.',
    formula: 'v = f\\lambda, \\quad L_{\\text{open}} = \\frac{n\\lambda}{2}, \\quad L_{\\text{closed}} = \\frac{(2n-1)\\lambda}{4}',
    graph: { yVariable: 'wavelength', regressionType: 'linear' as const },
    calculation: 'Use the measured frequency $f$ and wavelength $\\lambda$ to calculate the speed of sound $v = f\\lambda$ and identify the harmonic number $n$.',
    error: 'Discuss open-end correction, uncertainty in locating nodes/antinodes, room temperature, and frequency-reading resolution.',
  },
  {
    id: 'honors-sound-resonance',
    sampleId: 'honors-resonance-tube',
    category: 'Honors Physics / Sound Waves',
    title: 'Honors Lab: Resonance Tube and Tuning Forks',
    objective: 'Compare resonant frequencies with tube length $L$ and infer the sound wavelength $\\lambda$.',
    formula: 'f = \\frac{v}{\\lambda}, \\quad \\Delta L_{\\text{res}} = \\frac{\\lambda}{2}',
    graph: { yVariable: 'resonantFrequency', regressionType: 'linear' as const },
    calculation: 'Determine the experimental speed of sound from the resonance-length interval $\\Delta L = \\lambda / 2$.',
    error: 'Discuss tuning-fork frequency tolerance, resonance-peak width judgment, and end correction.',
  },
  {
    id: 'honors-sound-doppler',
    sampleId: 'honors-doppler-effect',
    category: 'Honors Physics / Sound Waves',
    title: 'Honors Lab: Doppler Effect',
    objective: 'Compare observed frequency $f_{\\text{obs}}$ while a sound source approaches and recedes from the microphone.',
    formula: 'f_{\\text{obs}} = f_{\\text{source}} \\left(\\frac{v}{v \\mp v_{\\text{source}}}\\right)',
    graph: { yVariable: 'frequency', regressionType: 'none' as const },
    calculation: 'Use the approaching and receding frequencies to estimate the speed of the moving source $v_{\\text{source}}$.',
    error: 'Discuss background noise, non-constant source speed along the line of sight, microphone response, and FFT window duration.',
  },
  {
    id: 'honors-light-reflection',
    sampleId: 'honors-plane-mirror-reflection',
    category: 'Honors Physics / Light Waves',
    title: 'Honors Lab: Law of Reflection',
    objective: 'Verify experimentally that the angle of incidence equals the angle of reflection ($\\theta_i = \\theta_r$).',
    formula: '\\theta_i = \\theta_r',
    graph: { yVariable: 'reflectionAngle', regressionType: 'linear' as const },
    calculation: 'Graph $\\theta_r$ versus $\\theta_i$ and determine the linear slope and vertical intercept.',
    error: 'Discuss laser beam width, normal-line construction accuracy, mirror alignment, and protractor uncertainty.',
  },
  {
    id: 'honors-light-refraction',
    sampleId: 'honors-snells-law',
    category: 'Honors Physics / Light Waves',
    title: 'Honors Lab: Snell’s Law and Index of Refraction',
    objective: 'Determine the refractive index $n$ of a transparent medium from incident and refracted angles.',
    formula: 'n_1 \\sin\\theta_1 = n_2 \\sin\\theta_2',
    graph: { yVariable: 'sinRefractedAngle', regressionType: 'linear' as const },
    calculation: 'Use the slope of $\\sin\\theta_1$ versus $\\sin\\theta_2$ to determine the refractive index $n_2$.',
    error: 'Discuss beam width, angle construction on video frames, block alignment, and reading precision.',
  },
  {
    id: 'honors-light-tir',
    sampleId: 'honors-total-internal-reflection',
    category: 'Honors Physics / Light Waves',
    title: 'Honors Lab: Total Internal Reflection',
    objective: 'Measure the critical angle $\\theta_c$ and relate it to total internal reflection in transparent media.',
    formula: '\\sin\\theta_c = \\frac{n_2}{n_1} \\quad (n_1 > n_2)',
    graph: { yVariable: 'transmittedIntensity', regressionType: 'none' as const },
    calculation: 'Estimate the critical angle $\\theta_c$ at which refraction disappears and calculate $n_1/n_2$.',
    error: 'Discuss identifying the exact intensity threshold, beam divergence, and surface imperfections.',
  },
  {
    id: 'honors-light-interference',
    sampleId: 'honors-diffraction-interference',
    category: 'Honors Physics / Light Waves',
    title: 'Honors Lab: Diffraction or Double-Slit Interference',
    objective: 'Determine light wavelength $\\lambda$ from bright fringe spacing and known slit geometry.',
    formula: 'd\\sin\\theta = m\\lambda, \\quad y_m \\approx \\frac{m\\lambda L}{d}',
    graph: { yVariable: 'fringePosition', regressionType: 'linear' as const },
    calculation: 'Use the fringe-position versus order $m$ slope to calculate the laser wavelength $\\lambda$.',
    error: 'Discuss fringe-center uncertainty, screen distance $L$, slit spacing $d$ tolerance, and detector saturation.',
  },
  {
    id: 'honors-electrostatics-charge',
    sampleId: 'honors-electric-charge-polarization',
    category: 'Honors Physics / Electric Forces and Fields',
    title: 'Honors Lab: Charge, Attraction, and Polarization',
    objective: 'Distinguish attraction, repulsion, polarization, and contact charge transfer from observed interactions.',
    formula: 'F_E = \\frac{k|q_1 q_2|}{r^2}',
    graph: { yVariable: 'interactionObservation', regressionType: 'none' as const },
    calculation: 'Classify each interaction and explain how induced charge polarization produces net attraction on neutral conductors/insulators.',
    error: 'Discuss ambient humidity, unintended grounding, hidden charge transfer, and qualitative visual judgment.',
  },
  {
    id: 'honors-electrostatics-field-map',
    sampleId: 'honors-electric-field-mapping',
    category: 'Honors Physics / Electric Forces and Fields',
    title: 'Honors Lab: Electric-Field Mapping',
    objective: 'Map equipotential contours and infer electric-field direction and strength $E$.',
    formula: 'E = -\\frac{\\Delta V}{\\Delta s}',
    graph: { yVariable: 'potential', regressionType: 'linear' as const },
    calculation: 'Calculate local electric field magnitude $|\\vec{E}|$ from potential differences $\\Delta V$ across spacing $\\Delta s$.',
    error: 'Discuss probe contact consistency, conductive-paper uniformity, voltmeter resolution, and contour interpolation.',
  },
  {
    id: 'honors-capacitor-charging',
    sampleId: 'honors-capacitor-charging',
    category: 'Honors Physics / Capacitors',
    title: 'Honors Lab: Capacitor Charging',
    objective: 'Measure capacitor voltage $V_C(t)$ versus time and determine the $RC$ time constant $\\tau$.',
    formula: 'V_C(t) = V_0\\left(1 - e^{-t/(RC)}\\right), \\quad \\tau = RC',
    graph: { yVariable: 'capacitorVoltage', regressionType: 'exponential' as const },
    calculation: 'Fit the charging curve to determine $\\tau = RC$ and calculate $C$ from known resistance $R$.',
    error: 'Discuss meter sampling intervals, resistor tolerance, capacitor leakage, wiring resistance, and exponential fit residuals.',
  },
  {
    id: 'honors-capacitor-discharging',
    sampleId: 'honors-capacitor-discharging',
    category: 'Honors Physics / Capacitors',
    title: 'Honors Lab: Capacitor Discharging',
    objective: 'Fit exponential voltage decay and linearize $\\ln(V_C/V_0)$ to find $\\tau = RC$.',
    formula: 'V_C(t) = V_0 e^{-t/(RC)}, \\quad \\ln\\!\\left(\\frac{V_C}{V_0}\\right) = -\\frac{t}{RC}',
    graph: { yVariable: 'lnCapacitorVoltage', regressionType: 'linear' as const },
    calculation: 'Use the negative slope $-1/(RC)$ of $\\ln(V_C)$ versus $t$ to determine $\\tau$ and capacitance $C$.',
    error: 'Discuss voltmeter zero offset, internal leakage, timing resolution, and low-voltage noise tail.',
  },
  {
    id: 'honors-circuits-series-parallel',
    sampleId: 'honors-series-parallel-circuits',
    category: 'Honors Physics / Electric Circuits',
    title: 'Honors Lab: Series and Parallel Resistors',
    objective: 'Test Ohm’s law ($V = IR$) and compare measured versus predicted equivalent resistance.',
    formula: 'V = IR, \\quad R_{\\text{series}} = \\sum R_i, \\quad \\frac{1}{R_{\\text{parallel}}} = \\sum \\frac{1}{R_i}',
    graph: { yVariable: 'voltage', regressionType: 'linear' as const },
    calculation: 'Determine experimental resistance from the $V$-$I$ slope and compare against series and parallel predictions.',
    error: 'Discuss resistor tolerance bands, meter internal loading, lead contact resistance, and instrument precision.',
  },
  {
    id: 'honors-circuits-kirchhoff',
    sampleId: 'honors-kirchhoff-loops',
    category: 'Honors Physics / Electric Circuits',
    title: 'Honors Lab: Kirchhoff’s Rules',
    objective: 'Test current conservation at junctions and potential conservation around closed circuit loops.',
    formula: '\\sum I_{\\text{junction}} = 0, \\quad \\sum \\Delta V_{\\text{loop}} = 0',
    graph: { yVariable: 'current', regressionType: 'none' as const },
    calculation: 'Evaluate $\\sum I_{\\text{in}} - \\sum I_{\\text{out}}$ at each junction and $\\sum \\Delta V$ around each closed loop.',
    error: 'Discuss ammeter insertion resistance, battery internal resistance, contact drops, and polarity sign conventions.',
  },
  {
    id: 'honors-magnetism-wire',
    sampleId: 'honors-wire-magnetic-field',
    category: 'Honors Physics / Magnetism',
    title: 'Honors Lab: Magnetic Field of a Current-Carrying Wire',
    objective: 'Determine how magnetic field strength $B$ varies with current $I$ and radial distance $r$.',
    formula: 'B = \\frac{\\mu_0 I}{2\\pi r}',
    graph: { yVariable: 'magneticField', regressionType: 'linear' as const },
    calculation: 'Test proportionality $B \\propto I$ at fixed $r$ and $B \\propto 1/r$ at fixed current.',
    error: 'Discuss Earth’s ambient magnetic field offset, Hall-probe orientation, finite wire geometry, and current drift.',
  },
  {
    id: 'honors-magnetism-solenoid',
    sampleId: 'honors-solenoid-field',
    category: 'Honors Physics / Magnetism',
    title: 'Honors Lab: Solenoid Field versus Current',
    objective: 'Measure internal magnetic field $B$ inside a solenoid as a function of current $I$ and turn density $n$.',
    formula: 'B = \\mu_0 n I, \\quad n = \\frac{N}{L}',
    graph: { yVariable: 'magneticField', regressionType: 'linear' as const },
    calculation: 'Use the $B$ vs. $I$ slope ($\\mu_0 n$) to infer turn density $n$ or verify $\\mu_0$.',
    error: 'Discuss finite-solenoid end effects, off-axis probe positioning, coil heating, and nearby ferromagnetic materials.',
  },
  {
    id: 'honors-induction-magnet-coil',
    sampleId: 'honors-magnet-coil-induction',
    category: 'Honors Physics / Electromagnetic Induction',
    title: 'Honors Lab: Magnet through a Coil',
    objective: 'Relate induced EMF polarity and peak magnitude to the rate of change of magnetic flux.',
    formula: '\\mathcal{E} = -N\\frac{d\\Phi_B}{dt}',
    graph: { yVariable: 'inducedVoltage', regressionType: 'none' as const },
    calculation: 'Compare opposite voltage peaks upon entry/exit and verify Lenz’s law polarity reversal.',
    error: 'Discuss coil resistance, magnet drop alignment, meter sampling rate, and varying magnet speed.',
  },
  {
    id: 'honors-induction-generator',
    sampleId: 'honors-generator-induction',
    category: 'Honors Physics / Electromagnetic Induction',
    title: 'Honors Lab: Generator Induction',
    objective: 'Relate peak induced voltage $\\mathcal{E}_{\\max}$ and AC frequency to coil angular speed $\\omega$.',
    formula: '\\mathcal{E}(t) = NBA\\omega\\sin(\\omega t), \\quad \\mathcal{E}_{\\max} = NBA\\omega',
    graph: { yVariable: 'peakVoltage', regressionType: 'linear' as const },
    calculation: 'Plot peak induced voltage versus rotation rate and test linear proportionality $\\mathcal{E}_{\\max} \\propto \\omega$.',
    error: 'Discuss uneven hand-cranking speed, internal coil resistance, sampling rate aliasing, and mechanical friction.',
  },
  {
    id: 'honors-em-waves-microwave',
    sampleId: 'honors-microwave-standing-wave',
    category: 'Honors Physics / Electromagnetic Waves',
    title: 'Honors Lab: Microwave Wavelength',
    objective: 'Determine microwave wavelength $\\lambda$ and speed $c$ from standing-wave node/antinode spacing.',
    formula: '\\Delta d = \\frac{\\lambda}{2}, \\quad c = f\\lambda',
    graph: { yVariable: 'intensity', regressionType: 'none' as const },
    calculation: 'Use node spacing $\\Delta d = \\lambda / 2$ and source frequency $f$ to calculate wave speed $c = f\\lambda$.',
    error: 'Discuss minimum-intensity location uncertainty, multipath reflections off nearby objects, and receiver horn width.',
  },
  {
    id: 'honors-em-waves-polarization',
    sampleId: 'honors-em-polarization',
    category: 'Honors Physics / Electromagnetic Waves',
    title: 'Honors Lab: Electromagnetic-Wave Polarization',
    objective: 'Measure transmitted wave intensity $I$ versus analyzer angle $\\theta$ and test Malus’s Law.',
    formula: 'I(\\theta) = I_0 \\cos^2\\theta',
    graph: { yVariable: 'intensity', regressionType: 'sine' as const },
    calculation: 'Plot $I$ versus $\\theta$ (and $I$ versus $\\cos^2\\theta$) to verify extinction at $90^\\circ$ and $270^\\circ$.',
    error: 'Discuss polarizer angular alignment, stray ambient background signal, and non-ideal polarizer extinction ratio.',
  },
] as const;

const HONORS_TEMPLATES: LabWorksheetTemplate[] = HONORS_TEMPLATE_SPECS.map((spec) => ({
  id: spec.id,
  matchingSampleIds: [spec.sampleId],
  category: spec.category,
  title: spec.title,
  course: 'Honors Physics',
  objectives: [
    spec.objective,
    'Record direct observations or instrument readings from the real video.',
    'Support your conclusion with a graph, calculation, and uncertainty discussion.',
  ],
  theorySummary: `Use the real-video measurements to test the physical model for: ${spec.objective}`,
  relevantFormulas: [
    spec.formula,
    '\\text{\\% Error} = \\frac{|\\text{Experimental} - \\text{Accepted}|}{|\\text{Accepted}|} \\times 100\\%',
  ],
  recommendedGraph: spec.graph,
  questions: HONORS_QUESTIONS(spec.category, 'the primary measured variable', spec.calculation, spec.error),
}));

const MECHANICS_TEMPLATES: LabWorksheetTemplate[] = [
  {
    id: 'lab-uniform-motion',
    matchingSampleIds: [
      'fizziq-uniform-ball',
      'fizziq-train-uniform',
      'tracker-uniform-ball-fast',
      'tracker-uniform-ball-slow',
    ],
    category: '1D Kinematics & Constant Velocity',
    title: 'Lab 1: Uniform Linear Motion & Velocity Verification',
    course: 'AP Physics 1 / Mechanics & Kinematics',
    objectives: [
      'Investigate the position-time relationship $x(t)$ for an object moving with near-zero net horizontal force.',
      'Perform a linear regression fit $x(t) = v_x t + x_0$ to determine experimental velocity $v_x$.',
      'Verify that horizontal acceleration $a_x \\approx 0$ within experimental uncertainty (Newton’s First Law).',
    ],
    theorySummary:
      'According to Newton’s First Law of Motion, an object continues at constant velocity unless acted upon by a non-zero net external force. In uniform 1D motion, $x(t) = x_0 + v_x t$, producing a straight line on an $x$ vs. $t$ graph whose slope equals the constant velocity $v_x = dx/dt$, while acceleration remains $a_x = dv_x/dt = 0$.',
    relevantFormulas: [
      'v_x = \\frac{\\Delta x}{\\Delta t} = \\frac{x_2 - x_1}{t_2 - t_1}',
      'x(t) = v_x \\cdot t + x_0',
      'a_x = \\frac{dv_x}{dt} = 0\\text{ m/s}^2',
    ],
    recommendedGraph: {
      yVariable: 'x',
      regressionType: 'linear',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: What shapes do you predict for $x(t)$ and $v_x(t)$? Explain using Newton’s First Law.',
        hint: 'Consider whether any significant horizontal forces (friction, air drag, or external pushes) act during the analyzed interval.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Calibration & Origin Setup: Identify the reference scale object used in the video, its real length in meters, and where you placed $(0,0)$.',
        hint: 'Check the Scale bar on the video frame to confirm pixels-per-meter calibration.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Graphical Analysis & Linear Fit: Attach your $x(t)$ graph. Record your slope, intercept, and $R^2$ correlation coefficient.',
        hint: 'Click + Graph at the top (or Notebook inside the Graph view) to attach your fitted $x(t)$ plot.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Experimental Velocity Measurement: Enter the magnitude of your measured constant speed $|v_x|$ in $\\text{m/s}$ below.',
        expectedValue: 0.95,
        unit: 'm/s',
        tolerancePercent: 35,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Error Analysis & Uncertainty: Discuss systematic and random error sources (camera parallax, motion blur, rolling resistance, or frame-rate limits).',
        hint: 'Check whether $v_x(t)$ trends slightly downward at late times due to rolling friction.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Summarize whether your data confirms constant-velocity motion and how well $R^2$ supports $a_x \\approx 0$.',
        hint: 'Quote your measured $v_x$ value alongside the $R^2$ from your regression fit.',
      },
    ],
  },
  {
    id: 'lab-accelerated-friction',
    matchingSampleIds: [
      'fizziq-train-accelerated',
      'fizziq-train-friction',
      'fizziq-curling-stone',
      'fizziq-ski-downhill',
      'fizziq-spacex-landing',
      'fizziq-bubble-liquid',
      'fizziq-badminton-smash',
      'fizziq-traffic-flow',
      'tracker-block-on-cart',
      'tracker-flextrack-races',
    ],
    category: 'Dynamics, Acceleration & Friction',
    title: 'Lab 2: Accelerated Motion, Net Force & Resistive Dynamics',
    course: 'AP Physics 1 / AP Physics C: Mechanics',
    objectives: [
      'Track position $x(t)$ and velocity $v(t)$ of an object experiencing sustained acceleration, friction, incline gravity, or fluid drag.',
      'Determine net acceleration $a$ from a quadratic fit $x(t) = At^2 + Bt + C$ ($a = 2A$) and a linear fit on $v(t)$.',
      'Apply Newton’s Second Law ($\\Sigma \\vec{F} = m\\vec{a}$) to extract net force, coefficient of kinetic friction $\\mu_k$, or terminal speed.',
    ],
    theorySummary:
      'Under a constant net force $\\Sigma F$, kinematics obeys $v(t) = v_0 + a t$ and $x(t) = x_0 + v_0 t + \\frac{1}{2}a t^2$. For horizontal kinetic friction slowing a sliding mass, $a = -\\mu_k g$. For an inclined track at angle $\\theta$, $a = g(\\sin\\theta - \\mu_k\\cos\\theta)$. Under fluid drag ($F_{\\text{drag}} \\propto v$ or $v^2$), speed asymptotically approaches terminal velocity $v_T$ where net force vanishes.',
    relevantFormulas: [
      '\\Sigma \\vec{F} = m\\vec{a}',
      'x(t) = x_0 + v_0 t + \\frac{1}{2} a t^2, \\quad v(t) = v_0 + a t',
      'f_k = \\mu_k N \\implies \\mu_k = \\frac{|a|}{g}\\text{ (flat track)}',
    ],
    recommendedGraph: {
      yVariable: 'vx',
      regressionType: 'linear',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Free-Body Diagram & Hypothesis: Identify all forces acting on the object and predict the signs of $v$ and $a$ (speeding up vs. slowing down).',
        hint: 'When velocity and acceleration point in the same direction, the object speeds up; when opposite, it slows down.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Scale, Axes & Orientation: Describe how you calibrated the ruler and aligned the coordinate axes (e.g., $+X$ along the track or incline).',
        hint: 'For inclined motion, you can rotate the Coordinate Axes along the ramp slope.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Velocity & Position Curve Fits: Attach your $x(t)$ or $v_x(t)$ graph. Compare acceleration $a = 2A$ (from quadratic position fit) with the slope of $v(t)$.',
        hint: 'Toggle Acc/Dec Lines on the tracker video to inspect speeding-up vs. braking intervals.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Acceleration Magnitude: Enter your measured acceleration magnitude $|a|$ in $\\text{m/s}^2$ below.',
        expectedValue: 1.5,
        unit: 'm/s²',
        tolerancePercent: 85,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Non-Constant Forces & Uncertainty: Did acceleration stay constant across the whole run, or did aerodynamic drag / uneven friction cause $a(t)$ to vary?',
        hint: 'Check whether $v(t)$ curves instead of forming a straight line.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Connect your measured acceleration and mass ($F_{\\text{net}} = ma$) to the physical mechanism driving or braking the motion.',
        hint: 'Report $a$, $F_{\\text{net}}$, and $\\mu_k$ (if friction dominates) with uncertainty.',
      },
    ],
  },
  {
    id: 'lab-free-fall',
    matchingSampleIds: [
      'fizziq-freefall',
      'fizziq-freefall-ball',
      'tracker-balldrop',
      'tracker-balltossup',
      'tracker-which-lands-first',
    ],
    category: '1D Kinematics & Gravitational Acceleration',
    title: 'Lab 3: Free Fall & Determination of Gravitational Acceleration ($g$)',
    course: 'AP Physics 1 / Kinematics & Gravity',
    objectives: [
      'Measure the vertical position $y(t)$ and velocity $v_y(t)$ of an object in free fall.',
      'Fit a quadratic curve $y(t) = A t^2 + B t + C$ to extract experimental gravitational acceleration $g_{\\text{exp}} = 2|A|$.',
      'Cross-check $g_{\\text{exp}}$ from the linear slope of $v_y(t) = -g t + v_{0y}$ against $9.81\\text{ m/s}^2$.',
      'Compute percent error and evaluate aerodynamic drag or mass independence (Galileo’s equivalence).',
    ],
    theorySummary:
      'Near Earth’s surface without significant air resistance, all freely falling objects experience constant downward acceleration $g \\approx 9.81\\text{ m/s}^2$, independent of mass. Position and velocity follow $v_y(t) = v_{0y} - g t$ and $y(t) = y_0 + v_{0y} t - \\frac{1}{2} g t^2$. On $y$ vs. $t$, the quadratic coefficient $A = -\\frac{1}{2}g$, giving $g = 2|A|$; on $v_y$ vs. $t$, the slope is $-g$.',
    relevantFormulas: [
      'y(t) = y_0 + v_{0y}t - \\frac{1}{2}gt^2',
      'v_y(t) = v_{0y} - g t',
      'g_{\\text{exp}} = 2|A| \\quad \\text{(from } y = At^2 + Bt + C\\text{)}',
      '\\text{\\% Error} = \\frac{|g_{\\text{exp}} - 9.81|}{9.81} \\times 100\\%',
    ],
    recommendedGraph: {
      yVariable: 'y',
      regressionType: 'quadratic',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: Why is $y(t)$ parabolic rather than linear during free fall, and what should the $v_y(t)$ slope equal?',
        hint: 'Acceleration is the time derivative of velocity ($a_y = dv_y/dt = -g$), so $y(t)$ integrates twice to a quadratic.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Calibration & Origin Setup: Identify the vertical reference bar length and where you placed the coordinate origin ($y = 0$, $+Y$ Up).',
        hint: 'Make sure $+Y$ Up is selected so downward acceleration is negative ($a_y = -g$).',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Quadratic $y(t)$ & Linear $v_y(t)$ Fits: Attach your graph. Record quadratic coefficient $A$ and compute $g_{\\text{exp}} = 2|A|$.',
        hint: 'For 1D toss-up videos, note that $v_y = 0$ at the apex turning point while $a_y$ stays $-g$.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Gravitational Acceleration Measurement: Enter your calculated value of $g$ in $\\text{m/s}^2$ below.',
        expectedValue: 9.81,
        unit: 'm/s²',
        tolerancePercent: 12,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Drag & Timing Uncertainty: Was your measured $g$ above or below $9.81\\text{ m/s}^2$? Evaluate motion blur, parallax, and air resistance.',
        hint: 'Air drag opposes motion, tending to make $|a_y|$ slightly smaller than $9.81\\text{ m/s}^2$.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: State whether your data confirms constant gravitational acceleration and report $g_{\\text{exp}}$ with percent error.',
        hint: 'Compare both the $y(t)$ quadratic method and the $v_y(t)$ slope method.',
      },
    ],
  },
  {
    id: 'lab-parabola',
    matchingSampleIds: [
      'fizziq-parabola',
      'fizziq-parabola-cinematique',
      'fizziq-juggler',
      'fizziq-football-penalty',
      'fizziq-basketball-shot',
      'fizziq-tennis-shot',
      'fizziq-golf-swing',
      'fizziq-javelin-throw',
      'fizziq-toyota-robot',
      'tracker-ball-toss',
      'tracker-cups-clips',
      'tracker-ball-toss-out',
      'tracker-landing-long',
    ],
    category: '2D Kinematics & Projectile Motion',
    title: 'Lab 4: Two-Dimensional Projectile Motion & Independence of Motions',
    course: 'AP Physics 1 / 2D Kinematics',
    objectives: [
      'Demonstrate Galileo’s principle of the independence of horizontal and vertical motion.',
      'Verify that horizontal velocity $v_x(t)$ remains approximately constant ($a_x \\approx 0$) while $v_y(t)$ varies linearly at $a_y = -g$.',
      'Determine launch speed $v_0 = \\sqrt{v_{0x}^2 + v_{0y}^2}$, launch angle $\\theta = \\arctan(v_{0y}/v_{0x})$, apex height, and horizontal range.',
    ],
    theorySummary:
      'For an ideal 2D projectile under gravity, $a_x = 0$ and $a_y = -g$. Thus $x(t) = x_0 + v_{0x}t$ and $y(t) = y_0 + v_{0y}t - \\frac{1}{2}gt^2$. Eliminating time yields the parabolic spatial path $y(x) = y_0 + (\\tan\\theta)\\,x - \\frac{g}{2v_0^2 \\cos^2\\theta}x^2$, where initial components satisfy $v_{0x} = v_0\\cos\\theta$ and $v_{0y} = v_0\\sin\\theta$.',
    relevantFormulas: [
      'v_{0x} = v_0 \\cos\\theta, \\quad v_{0y} = v_0 \\sin\\theta',
      'x(t) = x_0 + v_{0x} t \\implies a_x = 0',
      'y(t) = y_0 + v_{0y} t - \\frac{1}{2}g t^2 \\implies a_y = -g',
      'y_{\\max} = \\frac{v_{0y}^2}{2g}, \\quad R = \\frac{v_0^2 \\sin(2\\theta)}{g}',
    ],
    recommendedGraph: {
      yVariable: 'trajectory',
      regressionType: 'quadratic',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: State the independence of horizontal and vertical motion. What happens to $v_x$ and $v_y$ at the projectile apex?',
        hint: 'At the apex, $v_y = 0$, while $v_x$ and $a_y = -g$ remain non-zero.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Scale Calibration & Axes Origin: Record your reference scale length, pixels-per-meter factor, and chosen $(0,0)$ origin.',
        hint: 'Ensure $+Y$ Up is active so gravity appears as $-9.81\\text{ m/s}^2$.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Trajectory & Velocity Components: Attach your $y(x)$ trajectory and/or velocity graphs. Confirm $x(t)$ is linear while $y(t)$ is parabolic.',
        hint: 'Use + Graph and + Trajectory at the top of the Notebook to embed visual evidence.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Vertical Acceleration Verification: From your $y(t)$ quadratic fit or $v_y(t)$ slope, enter $|a_y|$ in $\\text{m/s}^2$ below.',
        expectedValue: 9.81,
        unit: 'm/s²',
        tolerancePercent: 18,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Launch Parameters & Air Drag: Compute $v_0$ and $\\theta$, and explain any deviations from an ideal parabola (drag, lift/spin, or out-of-plane motion).',
        hint: 'Fast sports projectiles (tennis, golf, javelin) exhibit noticeable aerodynamic drag or Magnus/lift forces.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Summarize how your measurements confirm 2D projectile kinematics and orthogonal independence.',
        hint: 'Contrast the constant slope of $x(t)$ with the constant curvature of $y(t)$.',
      },
    ],
  },
  {
    id: 'lab-pendulum',
    matchingSampleIds: [
      'fizziq-pendulum',
      'fizziq-pendulum-cinematique',
      'tracker-pendulum-harm',
      'tracker-pendulum-drag',
    ],
    category: 'Harmonic Motion & Oscillations',
    title: 'Lab 5: Simple & Damped Pendulum Harmonic Motion',
    course: 'AP Physics 1 / Oscillations & Energy',
    objectives: [
      'Track oscillatory position $x(t)$ and fit a sinusoidal model $x(t) = A\\sin(\\omega t + \\phi) + C$ to find period $T$ and frequency $f$.',
      'Test the small-angle period law $T = 2\\pi\\sqrt{L/g}$ and extract $g_{\\text{exp}} = 4\\pi^2 L / T^2$.',
      'Analyze kinetic-potential energy exchange $E_k \\leftrightarrow E_p$ and exponential amplitude decay $A(t) = A_0 e^{-\\gamma t}$ (when damped).',
    ],
    theorySummary:
      'For small angular displacements ($\\theta < 15^\\circ$), a pendulum’s tangential restoring force is proportional to displacement, generating Simple Harmonic Motion (SHM) with angular frequency $\\omega = \\sqrt{g/L}$ and period $T = 2\\pi\\sqrt{L/g}$ (independent of bob mass). Mechanical energy $E_m = \\frac{1}{2}mv^2 + mgy$ converts continuously between kinetic and potential forms unless aerodynamic damping dissipates energy via $A(t) = A_0 e^{-\\gamma t}$.',
    relevantFormulas: [
      'T = 2\\pi\\sqrt{\\frac{L}{g}} \\implies g = \\frac{4\\pi^2 L}{T^2}',
      '\\omega = 2\\pi f = \\frac{2\\pi}{T}',
      'E_m = \\frac{1}{2}mv^2 + mg\\Delta y',
    ],
    recommendedGraph: {
      yVariable: 'x',
      regressionType: 'sine',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: Does pendulum period $T$ depend on bob mass $m$? How would $T$ change if length $L$ were quadrupled?',
        hint: 'Examine $T = 2\\pi\\sqrt{L/g}$: mass $m$ cancels between inertia and gravity.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Pivot, Scale & Pendulum Length: State your scale calibration and effective pendulum length $L$ (pivot to bob center of mass).',
        hint: 'Measure $L$ directly using the Scale ruler from the support pivot to the center of the bob.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Sinusoidal Regression & Period: Attach your $x(t)$ graph. Record angular frequency $\\omega$, amplitude $A$, and experimental period $T$.',
        hint: 'In Curve Fit, select Sinusoidal Fit on $x(t)$ to extract $\\omega$ directly ($T = 2\\pi/\\omega$).',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Gravitational Acceleration from Period: Using $L$ and $T$, enter your calculated $g = 4\\pi^2 L / T^2$ in $\\text{m/s}^2$.',
        expectedValue: 9.81,
        unit: 'm/s²',
        tolerancePercent: 15,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Large-Angle & Damping Effects: Evaluate how finite swing amplitude or paddle/air drag alters period $T$ and energy $E_m(t)$.',
        hint: 'Compare peak heights across successive swings for damping decay.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Summarize how your oscillation data validates SHM kinematics and mechanical energy conservation.',
        hint: 'Identify where $E_k$ peaks versus where $E_p$ peaks along the arc.',
      },
    ],
  },
  {
    id: 'lab-springs-impulse',
    matchingSampleIds: [
      'tracker-bouncing-cart-spring',
      'tracker-spring-wars',
      'tracker-shm-scale',
      'fizziq-impact-choc',
    ],
    category: 'Impulse, Momentum & Spring Restoring Forces',
    title: 'Lab 6: Impulse–Momentum Theorem & Hooke’s Law Oscillations',
    course: 'AP Physics 1 / AP Physics C: Mechanics',
    objectives: [
      'Determine momentum change $\\Delta \\vec{p} = m(\\vec{v}_f - \\vec{v}_i)$ during a spring bounce, impact, or harmonic spring cycle.',
      'Measure contact duration $\\Delta t$ and compute average net force $F_{\\text{avg}} = \\Delta p / \\Delta t$ and impulse $J = \\int F(t)\\,dt$.',
      'Relate restoring force $F_s = -k\\Delta x$ and spring oscillation frequency $\\omega = \\sqrt{k/m}$ to spring stiffness $k$.',
    ],
    theorySummary:
      'During impact with a spring barrier or between coupled springs, the net force varies continuously with compression: $F_s(x) = -k\\Delta x$. By the Impulse–Momentum Theorem, $\\vec{J} = \\int_{t_i}^{t_f} \\Sigma \\vec{F}(t)\\,dt = \\Delta \\vec{p} = m\\Delta \\vec{v}$. On an $F_x(t)$ vs. $t$ plot, the signed area under the impact pulse equals $\\Delta p_x$; in spring SHM, $k = m\\omega^2 = 4\\pi^2 m / T^2$.',
    relevantFormulas: [
      'J_x = \\int_{t_i}^{t_f} F_x(t)\\,dt = \\Delta p_x = m(v_{fx} - v_{ix})',
      'F_{\\text{avg}} = \\frac{\\Delta p_x}{\\Delta t}, \\quad F_{\\text{peak}} \\approx \\frac{\\pi}{2} F_{\\text{avg}}\\text{ (half-sine)}',
      'F_s = -k\\Delta x, \\quad \\omega = \\sqrt{\\frac{k}{m}} \\implies k = m\\omega^2',
    ],
    recommendedGraph: {
      yVariable: 'px_m',
      regressionType: 'none',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: Sketch what $v_x(t)$, $p_x(t)$, and $F_x(t)$ look like before, during, and after a spring bounce or elastic impact.',
        hint: 'Notice that $\\Delta p$ during a rebound is much larger than for stopping dead because velocity reverses sign!',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Mass, Scale & Track Axes Calibration: Record cart/object mass $m$, scale ruler length, and whether you tilted the axes along the ramp.',
        hint: 'Enter the cart mass (e.g., $0.50\\text{ kg}$) in the bottom series panel before reading $p_x$ or $F_x$.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Momentum & Force–Time Curves: Attach your $p_x(t)$ (or $F_x(t)$ / $y(t)$) graph. Identify pre-impact $p_i$, post-impact $p_f$, and contact time $\\Delta t$.',
        hint: 'Use Area/Integral in Info View under the Graph tab to integrate $F_x(t)\\,dt$ directly.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Impulse–Momentum & Coefficient Check: Compare $\\Delta p_x = m(v_f - v_i)$ with the integral $\\int F_x\\,dt$. Enter your rebound speed ratio $|v_f / v_i|$ (or $k$ ratio) below.',
        expectedValue: 0.90,
        unit: 'ratio',
        tolerancePercent: 30,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Sampling Resolution & Damping: Explain how discrete video frame rate ($\\Delta t = 1/30\\text{ s}$), incline gravity component $mg\\sin\\theta$, or track friction affect your impulse measurement.',
        hint: 'Finite-difference derivatives smooth sharp impact peaks across 2–3 frames.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: State whether your experiment verifies $J = \\Delta p$ and energy loss across successive impacts/oscillations.',
        hint: 'Cite your measured percent difference between $\\int F\\,dt$ and $\\Delta p$.',
      },
    ],
  },
  {
    id: 'lab-collisions',
    matchingSampleIds: [
      'fizziq-elastic-collision',
      'tracker-collision-pucks',
      'fizziq-newton-cradle',
      'tracker-two-carts',
      'tracker-pucks-collide-seq',
    ],
    category: 'Collisions & Conservation of Momentum',
    title: 'Lab 7: Conservation of Linear Momentum & Center of Mass in Collisions',
    course: 'AP Physics 1 / AP Physics C: Mechanics',
    objectives: [
      'Track both colliding bodies (Object 1 & Object 2) before and after impact.',
      'Verify conservation of total system momentum $\\vec{P}_{\\text{total}} = m_1\\vec{v}_1 + m_2\\vec{v}_2 = \\text{constant}$.',
      'Verify that the system Center of Mass moves at constant velocity $\\vec{V}_{\\text{cm}}$ throughout the collision.',
      'Calculate kinetic energy retention and coefficient of restitution $e = |v_2\' - v_1\'|/|v_1 - v_2|$ to classify elasticity.',
    ],
    theorySummary:
      'By Newton’s Third Law, collision forces between two bodies are internal and equal/opposite ($\\vec{F}_{12} = -\\vec{F}_{21}$). When net external impulse is negligible, total momentum stays conserved: $\\vec{P}_i = \\vec{P}_f$, and Center of Mass velocity $\\vec{V}_{\\text{cm}} = \\vec{P}_{\\text{total}} / (m_1 + m_2)$ remains invariant across impact. Kinetic energy is conserved ($\\Delta E_k \\approx 0$, $e \\approx 1$) only in elastic collisions.',
    relevantFormulas: [
      '\\vec{P}_{\\text{total}} = m_1\\vec{v}_1 + m_2\\vec{v}_2 = \\text{constant}',
      '\\vec{V}_{\\text{cm}} = \\frac{m_1\\vec{v}_1 + m_2\\vec{v}_2}{m_1 + m_2}',
      'E_k = \\frac{1}{2}m_1 v_1^2 + \\frac{1}{2}m_2 v_2^2, \\quad e = \\frac{|\\vec{v}_2\' - \\vec{v}_1\'|}{|\\vec{v}_1 - \\vec{v}_2|}',
    ],
    recommendedGraph: {
      yVariable: 'px_m',
      regressionType: 'linear',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: Why should Center of Mass velocity $\\vec{V}_{\\text{cm}}$ remain constant even as individual objects abruptly change velocity at impact?',
        hint: 'Internal forces sum to zero: $\\Sigma \\vec{F}_{\\text{ext}} = M\\vec{a}_{\\text{cm}} \\approx 0$.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Two-Body Masses & Scale: Record masses $m_1$ and $m_2$, plus the reference length used to calibrate pixels per meter.',
        hint: 'Switch between Object 1 and Object 2 in the bottom series selector to track both bodies.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Momentum & Energy Graphs: Attach your $p_x(t)$ / $p_y(t)$ and $E_k(t)$ graphs. Compare $\\vec{P}_{\\text{before}}$ and $\\vec{P}_{\\text{after}}$.',
        hint: 'Enable Center of Mass (COM) overlay on the tracker video to observe the straight-line COM motion.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Coefficient of Restitution: Calculate initial and final relative speeds and enter your restitution coefficient $e$ (between $0$ and $1$) below.',
        expectedValue: 0.90,
        unit: 'restitution ratio',
        tolerancePercent: 25,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Kinetic Energy Loss & External Friction: Account for any small discrepancy in $\\vec{P}_{\\text{total}}$ or $\\Delta E_k$ (air-table friction, rotational spin, sound/heat).',
        hint: 'Rolling or glancing pucks can store part of initial kinetic energy in rotational motion.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: State whether linear momentum and kinetic energy were conserved, citing your exact percent discrepancy.',
        hint: 'Classify the collision as elastic ($e \\ge 0.85$) or inelastic ($e < 0.85$).',
      },
    ],
  },
  {
    id: 'lab-rotational-dynamics',
    matchingSampleIds: [
      'fizziq-cycloid',
      'fizziq-discus-throw',
      'fizziq-hammer-throw',
      'fizziq-platform-diving',
      'fizziq-speed-skating',
      'fizziq-bicycle-motion',
      'fizziq-cyclist-track',
      'tracker-bicycle-wheel',
      'tracker-tipping-cylinders',
      'tracker-diabolo-cm',
      'tracker-skater-300fps',
    ],
    category: 'Rotational Kinematics & Angular Momentum',
    title: 'Lab 8: Circular Motion, Centripetal Dynamics & Angular Momentum',
    course: 'AP Physics 1 / AP Physics C: Mechanics',
    objectives: [
      'Measure angular position $\\theta(t)$, angular velocity $\\omega = d\\theta/dt$, and tangential speed $v_t = \\omega r$.',
      'Verify centripetal acceleration $a_c = v^2/r = \\omega^2 r$ and centripetal force $F_c = m v^2 / r$.',
      'Investigate conservation of angular momentum $L = I\\omega$ or rotational stability and center-of-mass rolling paths (cycloid).',
    ],
    theorySummary:
      'For rotational motion at radius $r$, tangential speed satisfies $v = \\omega r$ and inward centripetal acceleration is $a_c = v^2/r = \\omega^2 r$, sustained by net inward radial force $F_c = mv^2/r$. In the absence of net external torque ($\\Sigma \\tau_{\\text{ext}} = 0$), total angular momentum $L = I\\omega$ stays constant—so reducing rotational inertia $I$ (such as pulling arms inward while spinning) increases angular speed $\\omega$.',
    relevantFormulas: [
      'v = \\omega r, \\quad a_c = \\frac{v^2}{r} = \\omega^2 r',
      'F_c = m\\frac{v^2}{r} = m\\omega^2 r',
      'L = I\\omega = \\text{constant (when } \\Sigma \\tau_{\\text{ext}} = 0\\text{)}',
    ],
    recommendedGraph: {
      yVariable: 'omega',
      regressionType: 'linear',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: How do tangential speed $v$ and centripetal force $F_c$ change if angular speed $\\omega$ doubles? What happens to $\\omega$ when moment of inertia $I$ decreases?',
        hint: 'Remember $F_c \\propto \\omega^2$ and $I_i \\omega_i = I_f \\omega_f$.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Pivot/Origin Placement & Polar Calibration: Describe where you placed the coordinate origin $(0,0)$ (axle, turn center, or axis) and how you calibrated radius $r$.',
        hint: 'Placing the Coordinate Origin right at the center of rotation makes polar outputs $\\theta(t)$ and $\\omega(t)$ exact!',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Angular Velocity & Polar Graphs: Attach your $\\omega(t)$, $\\theta(t)$, or $a_c(t)$ graph. Compute mean $\\omega$ or ratio $\\omega_f / \\omega_i$.',
        hint: 'Switch the Graph variable dropdown to Polar Angle $\\theta(t)$, Angular Velocity $\\omega(t)$, or Centripetal Accel $a_c(t)$.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Centripetal or Angular Check: Enter your primary measured angular speed $|\\omega|$ in $\\text{rad/s}$ (or critical tipping angle in degrees) below.',
        expectedValue: 6.28,
        unit: 'rad/s',
        tolerancePercent: 85,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Pivot Offset & 3D Perspective Uncertainty: How do off-center origin placement, slow-motion time scaling ($\\text{FPS}$), or camera angle affect $r$ and $\\omega$?',
        hint: 'Notice high-speed clips (e.g., 300 fps skater) require the matching FPS setting for true physical time.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Connect your measured $\\omega$, $a_c$, and $L$ values to circular dynamics or angular momentum conservation.',
        hint: 'Verify whether $v \\approx \\omega r$ agrees with your direct linear speed measurement.',
      },
    ],
  },
  {
    id: 'lab-energy-restitution',
    matchingSampleIds: [
      'fizziq-pole-vault',
      'tracker-bouncing-ball',
    ],
    category: 'Work, Energy & Coefficient of Restitution',
    title: 'Lab 9: Mechanical Energy Conservation, Transformation & Restitution',
    course: 'AP Physics 1 / Energy & Collisions',
    objectives: [
      'Track vertical height $y(t)$ and speed $v(t)$ to compute kinetic energy $E_k = \\frac{1}{2}mv^2$, gravitational potential energy $E_p = mgy$, and total energy $E_m = E_k + E_p$.',
      'Quantify energy dissipation per bounce or elastic-to-gravitational conversion efficiency.',
      'Measure the coefficient of restitution $e = \\sqrt{h_{n+1} / h_n} = |v_{\\text{rebound}} / v_{\\text{impact}}|$ across successive bounces.',
    ],
    theorySummary:
      'Total mechanical energy $E_m = E_k + E_p = \\frac{1}{2}mv^2 + mgy$ stays constant when only conservative gravity/elastic forces do work. When a bouncing ball hits a rigid floor, inelastic internal deformation dissipates energy each bounce, reducing rebound height according to $e = \\sqrt{h_{n+1}/h_n}$ and fractional energy loss $1 - e^2$. In pole vaulting, horizontal kinetic energy converts into pole elastic potential energy and then gravitational potential energy $mgh_{\\max}$.',
    relevantFormulas: [
      'E_k = \\frac{1}{2}m v^2, \\quad E_p = m g y, \\quad E_m = E_k + E_p',
      'e = \\sqrt{\\frac{h_{n+1}}{h_n}} = \\frac{|v_{\\text{rebound}}|}{|v_{\\text{impact}}|}',
      '\\frac{E_{n+1}}{E_n} = e^2',
    ],
    recommendedGraph: {
      yVariable: 'totalEnergy',
      regressionType: 'none',
    },
    questions: [
      {
        id: 'q-hyp',
        category: 'hypothesis',
        prompt: '1. Pre-Lab Hypothesis: Sketch how $E_k$, $E_p$, and $E_m$ behave over time during free flight versus across an impact bounce.',
        hint: 'During flight, $E_k + E_p$ stays flat; during impact, $E_m$ steps down permanently.',
      },
      {
        id: 'q-calib',
        category: 'calibration',
        prompt: '2. Reference Height & Ground Zero ($y=0$): Confirm your vertical ruler calibration and confirm $(0,0)$ is at the floor/takeoff reference level.',
        hint: 'Setting $y = 0$ at the floor ensures $E_p = 0$ right at impact.',
      },
      {
        id: 'q-graph',
        category: 'data-analysis',
        prompt: '3. Energy Transformation Curves: Attach your $y(t)$ and $E_k / E_p / E_m$ graphs. Compare peak $E_p$ values or bounce heights $h_1, h_2, h_3$.',
        hint: 'Compare peak potential energy before bounce 1 to peak potential energy after bounce 1.',
      },
      {
        id: 'q-calc',
        category: 'calculation',
        prompt: '4. Restitution / Efficiency Calculation: Enter your measured coefficient of restitution $e = \\sqrt{h_2/h_1}$ (or energy transfer efficiency $E_p/E_{k0}$) below.',
        expectedValue: 0.80,
        unit: 'ratio',
        tolerancePercent: 30,
      },
      {
        id: 'q-err',
        category: 'error-analysis',
        prompt: '5. Dissipation & Measurement Error: Where did missing mechanical energy go (thermal heat, sound wave emission, air resistance, or turf/mat compression)?',
        hint: 'Notice how bounce frame uncertainty near impact makes exact apex heights ($v_y=0$) more reliable than single-frame impact speeds.',
      },
      {
        id: 'q-conc',
        category: 'conclusion',
        prompt: '6. Scientific Conclusion: Summarize how closely total energy was conserved during flight and quantify fractional energy loss at impact.',
        hint: 'Compute percentage energy retained $= e^2 \\times 100\\%$.',
      },
    ],
  },
];

export const LAB_WORKSHEET_TEMPLATES: LabWorksheetTemplate[] = [
  ...MECHANICS_TEMPLATES,
  ...HONORS_TEMPLATES,
];

function findTemplateById(id: string): LabWorksheetTemplate {
  return LAB_WORKSHEET_TEMPLATES.find((t) => t.id === id) || LAB_WORKSHEET_TEMPLATES[0];
}

export function getLabTemplateForSample(sampleId: string): LabWorksheetTemplate {
  const found = LAB_WORKSHEET_TEMPLATES.find((t) => t.matchingSampleIds.includes(sampleId));
  if (found) return found;

  if (sampleId.startsWith('honors-')) {
    return findTemplateById('honors-sound-standing-waves');
  }
  if (sampleId.includes('fall') || sampleId.includes('chute') || sampleId.includes('drop')) {
    return findTemplateById('lab-free-fall');
  }
  if (sampleId.includes('parabole') || sampleId.includes('parabola') || sampleId.includes('toss')) {
    return findTemplateById('lab-parabola');
  }
  if (sampleId.includes('pendul')) {
    return findTemplateById('lab-pendulum');
  }
  if (sampleId.includes('spring') || sampleId.includes('shm') || sampleId.includes('choc')) {
    return findTemplateById('lab-springs-impulse');
  }
  if (sampleId.includes('collision') || sampleId.includes('puck') || sampleId.includes('cart')) {
    return findTemplateById('lab-collisions');
  }
  return findTemplateById('lab-uniform-motion');
}
