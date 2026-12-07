// Synchronous snapshot lifecycle shared by React and dependency-free regressions.
export function beginWearRead(scope){scope.snapshot=null;scope.pending=false;return ++scope.generation;}

export function invalidateWear(scope){scope.snapshot=null;if(scope.busy){scope.pending=true;return false;}scope.generation++;return true;}

export function beginWearMutation(scope,snapshot){if(!snapshot||scope.snapshot!==snapshot||scope.busy)return false;scope.busy=true;scope.snapshot=null;scope.pending=false;scope.generation++;return true;}

export function finishWearMutation(scope){scope.busy=false;const pending=scope.pending;scope.pending=false;return pending;}

export function acceptWearRead(scope,generation,before,after,snapshot){if(generation!==scope.generation||before!==after)return false;scope.snapshot=snapshot;return true;}
