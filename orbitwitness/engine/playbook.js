/* OrbitWitness engine — what the operator does at each level. Every action uses commands and procedures an
   operator already has; none needs new hardware on the satellite. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.OW = root.OW || {}).playbook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var STEPS = [
    { level: 0, name: 'CLEAR', trigger: 'No object shares your orbit plane.', actions: [
      { who: 'Service', what: 'Screen the catalogue for objects entering your plane.', cost: 'None' } ],
      doesNot: 'Says nothing about threats that need no proximity, such as a ground-side intrusion.' },
    { level: 1, name: 'WATCH', trigger: 'An object is within 0.16 deg of your orbit plane.', actions: [
      { who: 'Service', what: 'Add the object to the watchlist and track its altitude offset and along-track distance on every new element set.', cost: 'None' },
      { who: 'Operator', what: 'Record whether the object got there by a burn. A plane-match burn is the strongest early signal.', cost: 'None' } ],
      doesNot: 'Does not mean hostile. Rideshare neighbours share planes too.' },
    { level: 2, name: 'PARKED', trigger: 'A watched object holds the same orbit within 1,000 km on two consecutive element sets.', actions: [
      { who: 'Operator', what: 'Request tighter tracking of both objects from EU SST and any commercial provider.', cost: 'Service fee' },
      { who: 'Operator', what: 'Brief the duty team and confirm the two-site approval contacts.', cost: 'Minutes' },
      { who: 'Service', what: 'Start the evidence record and send it to the non-operator authority.', cost: 'None' } ],
      doesNot: 'Does not predict when, or whether, it will close.' },
    { level: 3, name: 'APPROACH', trigger: 'A watched object is closing and projected to arrive within 72 h, or is already inside 20 km.', actions: [
      { who: 'Operator', what: 'Require two-site approval for every command.', cost: 'Slower commanding' },
      { who: 'Operator', what: 'Freeze software and configuration uploads.', cost: 'Delayed maintenance' },
      { who: 'Operator', what: 'Allow no time-tagged script that runs beyond the next pass.', cost: 'Less automation' },
      { who: 'Flight dynamics', what: 'Pre-compute an evasive burn and the fuel it costs. Do not fly it yet.', cost: 'Hours of analysis' } ],
      doesNot: 'If the ground segment is already compromised, a procedural rule can be bypassed. Only independent onboard hardware closes that.' },
    { level: 4, name: 'CO-LOCATED', trigger: 'Inside 20 km on three or more element sets spanning 24 h.', actions: [
      { who: 'Operator', what: 'Notify the national authority and EU SST with the evidence record.', cost: 'None' },
      { who: 'Operator', what: 'Schedule payload operations to avoid pointing sensitive apertures at the object.', cost: 'Lost imaging time' },
      { who: 'Management', what: 'Decide whether to fly the pre-computed burn. A small satellite affords two to four in its life.', cost: 'Propellant' } ],
      doesNot: 'Does not identify intent, and cannot say which object is which once they are closer than the tracking floor.' },
    { level: 5, name: 'CLOSE', trigger: 'Separation at or under the tracking floor, or the catalogue goes silent while the object is near.', actions: [
      { who: 'Operator', what: 'Put the payload in a safe state and protect optics and receivers.', cost: 'Mission outage' },
      { who: 'Operator', what: 'Report the two objects as one unresolved pair. Do not label which is which.', cost: 'None' },
      { who: 'Service', what: 'Prepare the coverage recovery plan in case the satellite is lost.', cost: 'None' } ],
      doesNot: 'Does not stop the approach. Nothing on a small satellite can.' }
  ];
  return { STEPS: STEPS, forLevel: function (l) { return STEPS[l]; } };
});
