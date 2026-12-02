ADHD Life Organizer
Complete Development Specification for OpenCode
Version: 2.1
Project status: Ready for development
Initial platform: Responsive web application
Future platform: Native Android application
Product type: Private, multi-user AI personal organizer
---
1. Instructions to OpenCode
Act as the lead full-stack developer for this project.
Your responsibility is to build a complete, functional application based on this specification.
Do not just create a prototype, mockup, design, or development plan. Build the actual application.
Before coding:
Inspect the existing repository and understand its structure.
Identify existing code and dependencies.
Preserve useful existing work.
Identify missing components.
Establish a clear implementation order.
During development:
Implement features incrementally.
Connect the frontend to the real backend.
Use a real database.
Implement secure authentication.
Enforce strict user-data isolation.
Validate all inputs and AI outputs.
Write automated tests.
Fix errors before moving to the next milestone.
Keep documentation and the development log updated.
Do not mark unfinished features as complete.
If an external API key, account, or permission is required, implement the integration interface and document what the user must configure. Never pretend an integration is working when it has not been configured and tested.
Use sensible technical defaults where this document does not specify an implementation detail.
First objective: Deliver a working web application where users can create private accounts, capture unstructured thoughts, turn them into tasks, use AI to break tasks into manageable steps, and receive one useful next-action recommendation.
---
2. Product Vision
Build an AI-powered personal organizer for people who struggle with:
Organizing responsibilities.
Prioritizing tasks.
Remembering appointments and deadlines.
Starting tasks.
Finishing tasks.
Managing time.
Breaking large responsibilities into smaller steps.
Recovering when plans change.
Handling too many thoughts and responsibilities at once.
The application should function as an external brain and a kind personal executive assistant.
Users should be able to enter their thoughts without first organizing them.
For example:
"I need to finish my assignment, pay the electricity bill, call the dentist, clean my room, and prepare for tomorrow's meeting. The assignment is due Friday."
The application should identify the separate responsibilities, suggest appropriate categories, recognize the deadline, and help the user decide what to do first.
Product philosophy
Make organization easier, not more complicated.
Be supportive, not judgmental.
Reduce cognitive load.
Give users one clear next action.
Allow flexibility when plans change.
Never punish users for missing tasks.
Keep the user in control of decisions.
This is a productivity and organization tool, not a diagnostic or medical treatment application.
---
3. Central Feature: What Should I Do Now?
This is the defining experience of the application.
When users open their dashboard, they should see one recommended next action.
Example:
Your next step
Collect the research material for your assignment. Spend just 10 minutes getting started.
Why this recommendation?
Your assignment is due Friday. Collecting the material is a manageable first step toward completing it.
The recommendation engine should consider:
Deadlines.
Task priority.
Estimated duration.
Available time.
Calendar commitments, when connected.
Dependencies.
User preferences.
Current task status.
Previously completed tasks.
Postponed tasks.
The user's current plan.
Users must be able to:
Start the task.
Complete the task.
Postpone it.
Choose another recommendation.
View the full task.
Ask the AI assistant for help.
Never treat an AI recommendation as an instruction the user must follow.
---
4. Main Application Features
4.1 Authentication and Private Accounts
Every user must have their own private workspace.
Required:
Registration.
Login.
Logout.
Secure sessions.
Password hashing.
Password reset.
Profile management.
Account deletion.
Protected application routes.
Security requirements:
Use Argon2id or an appropriately configured modern password-hashing algorithm.
Use secure HTTP-only cookies where appropriate.
Apply CSRF protection when required by the authentication design.
Rate-limit authentication endpoints.
Never store plaintext passwords.
Never trust frontend-supplied user IDs for authorization.
Check record ownership on the backend for every protected operation.
Every user's tasks, conversations, preferences, calendar connections, and history must remain private.
Cross-user access must be impossible through normal API requests or manipulated identifiers.
4.2 Smart Inbox
The Smart Inbox is the simplest way to capture information.
Users can:
Enter a single task.
Enter several tasks together.
Write incomplete thoughts.
Write naturally without a template.
Capture reminders and responsibilities.
Edit captured information.
Ask AI to process the information.
Review suggestions before saving them.
Example:
"I have to finish the website, buy groceries, call my friend, and study Python. The website should be finished before Thursday."
The AI should separate these responsibilities and associate the Thursday deadline with the website task.
If the meaning is unclear, ask a question rather than inventing information.
For the first release, support text capture. Design the system so voice capture can be added later.
4.3 AI Task Manager
The AI should process captured information and identify:
Individual tasks.
Task categories.
Explicit deadlines.
Suggested priority.
Estimated duration.
Dependencies.
Suggested subtasks.
Missing information.
Categories:
Work.
Personal.
Education.
Health and appointments.
Household.
Financial.
Other.
Each task should contain:
Title.
Description.
Category.
Priority.
Status.
Due date.
Estimated duration.
Scheduled start.
Scheduled end.
Completion timestamp.
Original captured text.
Optional notes.
Optional subtasks.
Statuses:
Inbox.
To do.
In progress.
Completed.
Postponed.
Archived.
Priorities:
Low.
Normal.
High.
Urgent.
AI-generated categories, priorities, and estimates must be editable by the user.
Never silently invent a deadline or appointment.
4.4 Task Breakdown
Large tasks should be divided into manageable actions.
Example:
Task: Prepare a portfolio website.
Suggested steps:
Decide which projects to include.
Collect project images and information.
Choose a website layout.
Create the homepage.
Add project pages.
Review the website.
Publish the website.
Each subtask should be actionable and appropriately sized.
Do not unnecessarily break simple tasks into many steps.
Users must be able to edit, reorder, complete, and delete subtasks.
4.5 Today Dashboard
The dashboard is the main screen after login.
Display:
Friendly greeting.
Current date.
Recommended next action.
Today's tasks.
Upcoming deadlines.
Upcoming appointments.
Quick-capture input.
Basic progress.
AI assistant access.
The next-action recommendation should be the most prominent element.
Keep the dashboard calm and uncluttered.
Provide a useful empty state when there are no tasks.
4.6 AI Personal Assistant
Provide a conversational AI interface.
Example questions:
What should I do now?
What are my priorities today?
Help me plan tomorrow.
Break this task into smaller steps.
I have too much work. Help me organize it.
What am I forgetting?
I have 30 minutes. What can I accomplish?
I finished this task. What's next?
I missed my schedule. Help me reorganize.
The assistant should be able to use authorized backend tools to:
Retrieve tasks.
Create tasks.
Update tasks.
Complete tasks.
Break tasks into subtasks.
Retrieve deadlines.
Generate a daily plan.
Recommend the next action.
Maintain a conversation history for each user.
Ask for confirmation before consequential changes, especially changes to appointments or calendar commitments.
The AI must never access another user's data or conversation.
4.7 Focus Mode — Later Phase
Provide a distraction-reduced screen with:
One task at a time.
The next step of that task.
Optional focus timer.
Optional breaks.
Pause and stop controls.
Timers must be optional. No punishment for stopping.
4.8 Recovery Mode — Later Phase
Help users reorganize when they fall behind.
It should:
Identify overdue tasks.
Identify fixed commitments.
Identify flexible tasks.
Recalculate priorities.
Suggest revised schedules.
Recommend one small next step.
Example:
"Your schedule changed. Let's make a simpler plan for the rest of today."
Never use guilt or shame.
4.9 Progress and History — Later Phase
Track:
Completed tasks.
Daily activity.
Weekly summaries.
Recurring responsibilities.
Task history.
Schedule changes.
Progress information should be encouraging rather than competitive.
Avoid punitive streaks and negative performance language.
---
5. Google Calendar Integration
Google Calendar is a core planned capability.
Implement it after the basic task and AI workflows are stable.
Initial functionality
Connect a Google account using OAuth 2.0.
Read calendar events.
Retrieve upcoming commitments.
Identify free time.
Detect scheduling conflicts.
Use calendar information when recommending tasks.
Example:
A user has a meeting from 2 PM to 3 PM and free time from 4 PM to 5 PM.
The AI can recommend a suitable task for the available hour.
Later functionality
Create calendar events.
Update calendar events.
Two-way synchronization.
Suggest suitable time slots for larger tasks.
Divide tasks across multiple available periods.
Ask for confirmation before making consequential calendar changes.
Requirements:
Store OAuth tokens securely.
Encrypt sensitive tokens at rest.
Use appropriate OAuth scopes.
Allow users to disconnect their account.
Handle expired tokens and revoked permissions.
Handle calendar synchronization failures.
Do not claim integration is working until credentials, permissions, and actual synchronization have been tested.
---
6. Notifications
Planned for a later milestone.
Features:
Task reminders.
Appointment reminders.
Gentle follow-ups.
Flexible reminder intervals.
Quiet hours.
Frequency limits.
Notification actions.
Possible actions:
Start now.
Remind me later.
I'm busy.
Reschedule.
Mark complete.
Use Firebase Cloud Messaging for future Android push notifications.
The backend should schedule reminders independently of AI generation.
Respect device permissions and battery restrictions.
Avoid repeated or aggressive reminders.
---
7. Voice Assistant
Planned for a later milestone.
Support:
Voice task capture.
Spoken questions.
Spoken task completion.
Daily schedule summaries.
Spoken recommendations.
Conversational task breakdown.
Architecture:
Speech-to-text.
AI intent recognition.
Backend task and calendar tools.
Conversation context.
Text-to-speech.
Build the text assistant first.
External Google Assistant or Gemini integration is not required for the first release.
---
8. Technology Stack
Use this stack unless the existing repository or a documented technical constraint requires a change.
Frontend
Next.js.
React.
TypeScript.
Tailwind CSS.
Responsive layouts.
Reusable components.
Backend
Python.
FastAPI.
Pydantic.
SQLAlchemy.
Alembic.
Database
PostgreSQL.
Authentication
Secure server-side authentication and authorization.
Choose an implementation compatible with the separate frontend and backend.
AI
Create a provider-independent AI service layer.
Support:
Configurable hosted AI providers.
Optional local model providers such as Ollama.
Structured output validation.
Timeouts.
Error handling.
Usage limits where appropriate.
Development/mock mode.
AI credentials must be stored in backend environment variables.
The application must remain usable for non-AI task management when no AI provider is configured.
Clearly communicate when AI is unavailable.
Future Android application
Kotlin.
Native Android.
Same backend API.
Same user accounts and data.
Do not build the Android application in the MVP.
---
9. Project Structure
Suggested structure:
adhd-life-organizer/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── features/
│   ├── hooks/
│   ├── lib/
│   ├── services/
│   ├── types/
│   └── public/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── routes/
│   │   ├── core/
│   │   ├── db/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── ai/
│   │   └── main.py
│   ├── migrations/
│   └── tests/
│
├── docs/
│   ├── architecture.md
│   ├── api.md
│   ├── database.md
│   └── development-log.md
│
├── .env.example
├── .gitignore
└── README.md

Adapt this structure if necessary, but preserve clear separation between frontend, backend, and shared application logic.
---
10. Database Design
Use PostgreSQL with migrations, appropriate indexes, foreign keys, and constraints.
Users
id
email
password_hash
display_name
timezone
created_at
updated_at
User Preferences
id
user_id
preferred_working_hours
quiet_hours
reminder_preferences
AI preferences
created_at
updated_at
Tasks
id
user_id
title
description
category
priority
status
due_at
estimated_duration_minutes
scheduled_start
scheduled_end
completed_at
source_text
created_at
updated_at
Subtasks
id
user_id
parent_task_id
title
description
position
status
estimated_duration_minutes
completed_at
created_at
updated_at
Inbox Items
id
user_id
content
processing_status
created_at
updated_at
AI Conversations
id
user_id
title
created_at
updated_at
AI Messages
id
user_id
conversation_id
role
content
created_at
Calendar Connections — Later Phase
id
user_id
provider
encrypted_access_token
encrypted_refresh_token
token_expiry
connection_status
created_at
updated_at
All user-owned records must have an ownership relationship.
Enforce ownership in backend services and API routes.
Use transactions when several related records must be created or changed together.
Avoid storing unnecessary personal information.
---
11. Backend API
Use versioned endpoints under /api/v1.
Authentication
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/auth/me
POST   /api/v1/auth/password-reset

Tasks
GET    /api/v1/tasks
POST   /api/v1/tasks
GET    /api/v1/tasks/{task_id}
PATCH  /api/v1/tasks/{task_id}
DELETE /api/v1/tasks/{task_id}
POST   /api/v1/tasks/{task_id}/complete

Subtasks
GET    /api/v1/tasks/{task_id}/subtasks
POST   /api/v1/tasks/{task_id}/subtasks
PATCH  /api/v1/subtasks/{subtask_id}
DELETE /api/v1/subtasks/{subtask_id}

Inbox
GET    /api/v1/inbox
POST   /api/v1/inbox
POST   /api/v1/inbox/{item_id}/process
DELETE /api/v1/inbox/{item_id}

AI
POST   /api/v1/ai/parse
POST   /api/v1/ai/breakdown
POST   /api/v1/ai/recommendation
POST   /api/v1/ai/chat

Dashboard
GET    /api/v1/dashboard/today
GET    /api/v1/dashboard/upcoming

Add request validation, consistent response formats, appropriate HTTP status codes, and useful error handling.
Generate API documentation.
Every endpoint must verify the authenticated user's access to the requested records.
---
12. AI Behaviour
The AI should be supportive, clear, and practical.
It must:
Prefer short, actionable suggestions.
Break large tasks into manageable steps.
Avoid unnecessary complexity.
Ask questions when essential information is missing.
Distinguish confirmed information from inferred suggestions.
Never invent deadlines or calendar events.
Preserve user-provided details.
Avoid overwhelming users with too many options.
Recommend one next action when appropriate.
Structured AI output
Task parsing should return validated structured data.
Example:
{
  "tasks": [
    {
      "title": "Finish the assignment",
      "category": "education",
      "priority": "high",
      "due_at": null,
      "estimated_duration_minutes": 60,
      "subtasks": [
        {
          "title": "Collect research material",
          "estimated_duration_minutes": 15
        },
        {
          "title": "Write the first section",
          "estimated_duration_minutes": 25
        }
      ],
      "needs_clarification": false
    }
  ]
}

This is an example of the expected structure.
Validate all model responses before saving.
If the response is invalid, retry safely or return a clear error.
Never execute arbitrary code, SQL, or shell commands generated by AI.
The AI can only use explicitly authorized backend tools.
---
13. UI/UX Requirements
The design should feel calm, simple, modern, and welcoming.
Avoid making the product look like complicated project-management software.
Design principles
Clean visual hierarchy.
Generous spacing.
Readable typography.
Minimal clutter.
Clear actions.
Responsive desktop and mobile layouts.
Accessible contrast.
Keyboard navigation.
Useful empty states.
Clear loading and error states.
Avoid:
Too many dashboard widgets.
Excessive statistics.
Unnecessary animations.
Punitive streak counters.
Overwhelming forms.
Too many simultaneous choices.
Main navigation
Today.
Inbox.
Tasks.
AI Assistant.
Settings.
Use a mobile-friendly navigation pattern on smaller screens.
Required screens
Login and Registration
Application identity.
Email field.
Password field.
Login button.
Registration link.
Password reset.
Validation and error feedback.
Today Dashboard
Greeting.
Date.
Recommended next action.
Start and completion actions.
Today's tasks.
Upcoming commitments.
Quick task capture.
AI assistant access.
Inbox
Text capture.
Captured item list.
AI processing.
Review and confirmation.
Edit and delete actions.
Task Manager
Task list.
Search.
Category filters.
Priority filters.
Status filters.
Task details.
Subtask management.
Editing and completion.
AI Assistant
Conversation interface.
Message input.
Suggested prompts.
Conversation history.
Processing feedback.
Confirmation for consequential actions.
Settings
Profile.
Timezone.
Preferences.
AI configuration status.
Account management.
Logout.
---
14. Timezone and Dates
Default to Asia/Kolkata where appropriate for initial development, but allow each user to select a timezone.
Requirements:
Store timestamps in UTC.
Convert timestamps for display using the user's timezone.
Preserve timezone information for calendar integrations.
Distinguish date-only deadlines from exact appointment times.
Handle daylight-saving changes where applicable.
Never assume all users are in India.
---
15. Privacy and Security
Privacy is fundamental to this product.
Implement:
User-specific data ownership.
Server-side authorization.
Secure password hashing.
Secure session handling.
Input validation.
Safe database queries.
XSS protection.
CSRF protection where applicable.
Rate limiting.
Secret management.
Safe error messages.
Secure logging.
Account deletion.
Never:
Expose private information in public API responses.
Put secrets in frontend code.
Log passwords or OAuth tokens.
Mix AI context between users.
Send user information to an unconfigured AI provider.
Allow unauthorized access through manipulated resource IDs.
Document what information is sent to a configured AI provider.
Provide a way to delete an account and its associated data.
---
16. Development Milestones
Implement in this order.
Milestone 1 — Project Foundation
Inspect repository.
Initialize frontend and backend.
Configure PostgreSQL.
Configure environment variables.
Set up migrations.
Add a health-check endpoint.
Write setup documentation.
Completion criteria: Frontend, backend, and database run successfully.
Milestone 2 — Authentication and Privacy
Registration.
Login.
Logout.
Protected routes.
Session handling.
User ownership checks.
Authentication tests.
Cross-user access tests.
Completion criteria: Two users can register and use the application without accessing each other's data.
Milestone 3 — Main UI
Login screen.
Registration screen.
Dashboard.
Inbox.
Task Manager.
Task detail view.
AI Assistant screen.
Settings.
Mobile responsiveness.
Completion criteria: All primary screens render correctly and connect to the backend where applicable.
Milestone 4 — Task Management
Create tasks.
Edit tasks.
Delete tasks.
Change task status.
Manage subtasks.
Search and filter.
Record completion.
Completion criteria: Users can reliably manage their own tasks.
Milestone 5 — AI Integration
AI provider interface.
Configuration.
Inbox parsing.
Task categorization.
Task breakdown.
Structured output validation.
AI error handling.
Completion criteria: A user can enter messy text and receive editable task suggestions.
Milestone 6 — AI Assistant and Recommendations
Conversation history.
Task retrieval tools.
Task creation tools.
Task update tools.
Task completion tools.
Daily planning.
Next-action recommendation.
Completion criteria: The assistant can use the authenticated user's data to help organize their day and recommend a practical next step.
Milestone 7 — Testing and MVP Release
Backend tests.
Frontend tests.
Authentication tests.
Data-isolation tests.
AI output tests.
Responsive layout tests.
Error handling.
Setup instructions.
Deployment instructions.
Completion criteria: The MVP works reliably in a clean environment and has documented setup instructions.
Milestone 8 — Google Calendar
OAuth.
Calendar connection.
Read events.
Find free periods.
Scheduling suggestions.
Later, approved event creation and synchronization.
Milestone 9 — Notifications
Reminder scheduling.
User preferences.
Quiet hours.
Notification actions.
Push notification infrastructure.
Milestone 10 — Voice and Advanced Features
Speech-to-text.
Text-to-speech.
Voice task capture.
Focus Mode.
Recovery Mode.
Advanced scheduling.
Weekly summaries.
Milestone 11 — Native Android
Kotlin application.
Shared backend API.
Authentication.
Task synchronization.
Notifications.
Voice assistant.
Android-specific user experience.
---
17. Testing and Acceptance Criteria
The following scenarios must be tested.
Authentication
A new user can register.
A registered user can log in.
An invalid password is rejected.
A user can log out.
Protected routes reject unauthenticated requests.
Privacy
User A cannot retrieve User B's tasks.
User A cannot modify User B's tasks.
User A cannot delete User B's tasks.
User A cannot access User B's AI conversations.
Changing a resource ID cannot bypass authorization.
Task management
A user can create a task.
A user can edit a task.
A user can complete a task.
A user can create subtasks.
A user can filter tasks.
Completed tasks are reflected in the dashboard.
AI
Messy text can be parsed into separate tasks.
Explicit deadlines are correctly identified.
Uncertain information is not fabricated.
Large tasks can be broken into smaller steps.
AI output is validated.
AI failures do not corrupt saved data.
The AI only accesses the current user's authorized information.
Dashboard
The dashboard shows the correct user's tasks.
A next action is recommended when suitable tasks exist.
Empty states work.
Completed tasks are no longer presented as incomplete.
Responsive design
Login works on mobile.
Dashboard works on mobile.
Task management works on mobile.
Navigation works on desktop and mobile.
Do not mark the MVP complete until the mandatory tests pass.
---
18. Environment Configuration
Create .env.example containing the required configuration names.
For example:
DATABASE_URL=
SECRET_KEY=
FRONTEND_URL=
BACKEND_URL=

AI_PROVIDER=
AI_API_KEY=
AI_MODEL=
OLLAMA_BASE_URL=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

ENVIRONMENT=development

Add other variables as needed.
Never commit real credentials.
Document how to configure and run the application.
---
19. Documentation Requirements
Maintain these files:
README.md
Project overview.
Prerequisites.
Installation.
Environment setup.
Database setup.
Running frontend and backend.
Running tests.
docs/architecture.md
System architecture.
Frontend/backend separation.
AI integration design.
Authentication design.
docs/api.md
API endpoints.
Request formats.
Response formats.
Authentication requirements.
docs/database.md
Database tables.
Relationships.
Migrations.
docs/development-log.md
Completed milestones.
Current milestone.
Implemented features.
Known issues.
Remaining work.
Next recommended development task.
Keep the development log updated so another development session can continue without repeating completed work.
---
20. Important Development Rules
Build a functional MVP before implementing advanced features.
Do not build the Android app yet.
Do not make Google Calendar or notification integrations a blocker for the first release.
Do not use fake AI output without clearly identifying development mode.
Do not compromise user-data isolation for convenience.
Do not hardcode secrets.
Do not create unnecessary complexity.
Keep the interface simple and accessible.
Test every major feature.
Document technical decisions.
Preserve the ability to use the same backend from a future Android application.
Do not silently remove features or requirements from this specification.
---
21. Definition of Success
The first release is successful when a person can:
Open the website.
Register a private account.
Log in securely.
Enter a messy list of responsibilities.
Have the AI identify and organize the tasks.
Review and edit the suggestions.
Break large tasks into smaller steps.
View the tasks on their dashboard.
Ask the AI what to do next.
Receive one useful, manageable recommendation.
Complete tasks and see their progress.
Return later and find their information safely saved.
The application must work on desktop and mobile browsers.
The architecture must be ready for future Android development.
---
22. First Action for OpenCode
Start by inspecting the repository.
Then:
Create or adapt the project structure.
Configure the frontend, backend, and database.
Establish the authentication and data-isolation foundation.
Implement the first functional screens.
Continue through the milestones in order.
Do not stop after writing another plan.
If a decision is genuinely blocked by missing information, explain the specific blocker and continue with independent work.
At the end of each development session, report:
What was implemented.
What was tested.
What works.
What remains incomplete.
Any configuration the user must provide.
The next recommended development step.
Final instruction: Build this as a real, maintainable, secure application—not merely a visual demonstration.