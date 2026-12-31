import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/taskora_email_test';
process.env.BREVO_API_KEY = 'test-brevo-key';
process.env.SMTP_FROM = 'sender@example.com';
process.env.CLIENT_URL = 'https://taskora.example.com';

const email = await import('../services/email.js');

function mockFetch(handler) {
  const previous = globalThis.fetch;
  globalThis.fetch = handler;
  return () => { globalThis.fetch = previous; };
}

test('welcome email includes branding, CTA and plain-text fallback', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response(JSON.stringify({}), { status: 201, headers: { 'Content-Type': 'application/json' } });
  });
  try {
    assert.equal(await email.sendWelcomeEmail({ to: 'person@example.com', name: 'Partha' }), true);
  } finally {
    restore();
  }
  assert.equal(payload.subject, 'Welcome to Taskora');
  assert.match(payload.htmlContent, /Open Taskora/);
  assert.match(payload.htmlContent, /taskora\.example\.com/);
  assert.match(payload.textContent, /Welcome to Taskora/);
  assert.equal(payload.attachment.length, 1);
  assert.equal(payload.attachment[0].name, 'Taskora_New_User_Handbook.pdf');
  assert.equal(Buffer.from(payload.attachment[0].content, 'base64').subarray(0, 5).toString(), '%PDF-');
});

test('project invitation includes project, role and expiry notice', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendProjectInvitationEmail({
      to: 'person@example.com',
      inviterName: 'Alice',
      projectName: 'Website Relaunch',
      role: 'admin',
      projectUrl: 'https://taskora.example.com/projects/123',
    });
  } finally {
    restore();
  }
  assert.match(payload.subject, /Website Relaunch/);
  assert.match(payload.htmlContent, /Alice/);
  assert.match(payload.htmlContent, /Website Relaunch/);
  assert.match(payload.htmlContent, /Admin/);
  assert.match(payload.htmlContent, /View Project/);
  assert.match(payload.textContent, /Project: Website Relaunch/);
  assert.match(payload.textContent, /You have been invited to join the project: Website Relaunch/);
  assert.match(payload.textContent, /expires in 7 days/);
});

test('project invitation acceptance notifies the project owner', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendProjectInvitationAcceptedEmail({
      to: 'owner@example.com',
      inviteeName: 'Bob Mehta',
      inviteeEmail: 'bob@example.com',
      projectName: 'Website Relaunch',
      projectUrl: 'https://taskora.example.com/projects/123',
    });
  } finally {
    restore();
  }
  assert.equal(payload.to[0].email, 'owner@example.com');
  assert.equal(payload.subject, 'Bob Mehta joined Website Relaunch on Taskora');
  assert.match(payload.htmlContent, /Bob Mehta/);
  assert.match(payload.htmlContent, /bob@example\.com/);
  assert.match(payload.htmlContent, /Website Relaunch/);
  assert.match(payload.htmlContent, /https:\/\/taskora\.example\.com\/projects\/123/);
  assert.match(payload.textContent, /accepted your invitation and joined the project/);
});

test('bug notification includes bug details and view link', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendBugNotificationEmail({
      to: 'owner@example.com',
      bugNumber: 7,
      bugTitle: 'Checkout fails',
      bugDescription: 'Payment submission returns an error.',
      projectName: 'Store',
      severity: 'Critical',
      reporterName: 'Bob',
      bugUrl: 'https://taskora.example.com/bugs?bug=abc',
    });
  } finally {
    restore();
  }
  assert.equal(payload.subject, 'BUG-7: Checkout fails — Store');
  assert.match(payload.htmlContent, /Critical/);
  assert.match(payload.htmlContent, /BUG-7/);
  assert.match(payload.htmlContent, /Store/);
  assert.match(payload.htmlContent, /Bob/);
  assert.match(payload.htmlContent, /Payment submission returns an error/);
  assert.match(payload.htmlContent, /View Bug/);
  assert.match(payload.textContent, /Project: Store/);
  assert.match(payload.textContent, /Bug ID: BUG-7/);
  assert.match(payload.textContent, /A new bug was reported in your project: Store/);
  assert.match(payload.textContent, /bugs\?bug=abc/);
});

test('workspace membership email identifies the workspace and role', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendWorkspaceMemberEmail({
      to: 'member@example.com',
      inviterName: 'Alice',
      workspaceName: 'Northwind Studio',
      role: 'member',
      workspaceUrl: 'https://taskora.example.com/',
    });
  } finally {
    restore();
  }
  assert.match(payload.subject, /Northwind Studio/);
  assert.match(payload.htmlContent, /Alice/);
  assert.match(payload.htmlContent, /Northwind Studio/);
  assert.match(payload.htmlContent, /Open Workspace/);
});

test('task assignment includes project, priority, due date and CTA', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendTaskAssignmentEmail({
      to: 'assignee@example.com',
      taskTitle: 'Publish release',
      taskDescription: 'Publish the final build.',
      projectName: 'Launch',
      assignerName: 'Alice',
      priority: 'Urgent',
      dueDate: '2026-12-31',
      taskUrl: 'https://taskora.example.com/tasks?task=abc&project=def',
    });
  } finally {
    restore();
  }
  assert.equal(payload.subject, 'Task assigned: Publish release — Launch');
  assert.match(payload.htmlContent, /Urgent/);
  assert.match(payload.htmlContent, /Launch/);
  assert.match(payload.htmlContent, /Alice/);
  assert.match(payload.htmlContent, /2026-12-31/);
  assert.match(payload.htmlContent, /View Task/);
  assert.match(payload.textContent, /Project: Launch/);
  assert.match(payload.textContent, /You have been assigned a new task in the project: Launch/);
  assert.match(payload.textContent, /tasks\?task=abc/);
});

test('notification delivery failure is non-throwing', async () => {
  const restore = mockFetch(async () => new Response('{}', { status: 500 }));
  try {
    assert.equal(await email.sendWelcomeEmail({ to: 'person@example.com', name: 'Partha' }), false);
  } finally {
    restore();
  }
});

test('password reset email remains configured and deliverable', async () => {
  let payload;
  const restore = mockFetch(async (_url, options) => {
    payload = JSON.parse(options.body);
    return new Response('{}', { status: 201 });
  });
  try {
    await email.sendPasswordResetEmail({
      to: 'person@example.com',
      name: 'Partha',
      resetUrl: 'https://taskora.example.com/reset-password?token=abc',
    });
  } finally {
    restore();
  }
  assert.equal(payload.subject, 'Reset Your Taskora Password');
  assert.match(payload.htmlContent, /Reset My Password/);
  assert.match(payload.textContent, /Reset My Password/);
});
