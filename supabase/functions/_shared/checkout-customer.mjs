// Verify provider identity before granting access to a customer's checkout history.
export function stripeModeFromSecret(key) {
  return typeof key==="string"&&/^(sk|rk)_live_/.test(key)?true:
    typeof key==="string"&&/^(sk|rk)_test_/.test(key)?false:null;
}

export function verifiedCheckoutCustomer(value,userId,expectedMode,expectedCustomerId=null) {
  if(!value||typeof value!=="object"||Array.isArray(value)||typeof userId!=="string"||!userId||
      typeof expectedMode!=="boolean"||value.object!=="customer"||value.deleted===true||
      typeof value.id!=="string"||!/^cus_[A-Za-z0-9_]+$/.test(value.id)||value.livemode!==expectedMode||
      !value.metadata||typeof value.metadata!=="object"||Array.isArray(value.metadata)||
      value.metadata.user_id!==userId||(expectedCustomerId!==null&&value.id!==expectedCustomerId))return null;
  return value.id;
}

export function stableCustomerMapping(storedId,createdId) {
  return typeof storedId==="string"&&/^cus_[A-Za-z0-9_]+$/.test(storedId)&&storedId===createdId;
}
