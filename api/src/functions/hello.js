const { app } = require('@azure/functions');

app.http('hello', {
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    return {
      jsonBody: { message: 'Hello from ClinicFlow API!' }
    };
  }
});
