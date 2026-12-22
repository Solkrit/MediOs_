function loginBody(email, password = 'SwasthOS@12345', hospitalCode) {
  return {
    email,
    password,
    hospitalCode:
      hospitalCode ||
      process.env.SwasthOS_TEST_HOSPITAL_CODE ||
      process.env.SwasthOS_DEMO_HOSPITAL_CODE ||
      'DEMO',
  };
}

module.exports = { loginBody };
