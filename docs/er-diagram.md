# Data model (ER diagram)

The diagram below is the data tier of Prodlike, drawn from
[`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). GitHub renders Mermaid
inline, so this page and the Prisma schema are the two sources of truth: the schema defines the
tables, this page explains how they fit together. `infra/db/schema.sql` holds the same model as
plain PostgreSQL `CREATE` statements.

How to read it: `||` is exactly one, `|o` is zero or one, `o{` is zero or many, and the label on
each line names the relationship. `PK` marks the primary key, `FK` a foreign key and `UK` a unique
column.

```mermaid
erDiagram
    USER ||--o{ COHORT : owns
    USER ||--o{ COHORT_MEMBER : joins
    USER |o--o{ SCENARIO : authors
    USER ||--o{ ATTEMPT : makes
    USER ||--o{ USER_BADGE : earns
    USER ||--o{ REFRESH_TOKEN : holds
    USER ||--o{ PASSWORD_RESET_TOKEN : requests
    USER ||--o{ FEEDBACK : gives

    COHORT ||--o{ COHORT_MEMBER : has
    COHORT ||--o{ ASSIGNMENT : receives
    SCENARIO ||--o{ ASSIGNMENT : is-set-as
    SCENARIO ||--o{ SCENARIO_VERSION : snapshots
    SCENARIO_VERSION ||--o{ ATTEMPT : is-played-in
    ASSIGNMENT |o--o{ ATTEMPT : generates

    ATTEMPT ||--o{ ATTEMPT_EVENT : records
    ATTEMPT ||--o{ RUBRIC_RESULT : scores
    ATTEMPT ||--o{ HINT_USAGE : uses
    ATTEMPT |o--o{ USER_BADGE : triggers
    BADGE ||--o{ USER_BADGE : is-awarded-as

    USER {
        string id PK
        string email UK "null for guests"
        string name
        Role role "GUEST, LEARNER, INSTRUCTOR, ADMIN"
        string passwordHash "bcrypt, null for guests"
        datetime createdAt
    }

    COHORT {
        string id PK
        string name
        string joinCode UK "code learners type to join"
        string ownerId FK
        datetime archivedAt
    }

    COHORT_MEMBER {
        string cohortId FK
        string userId FK
        datetime joinedAt "primary key is (cohortId, userId)"
    }

    SCENARIO {
        string id PK
        string slug UK "also the folder name in scenarios/"
        string title
        string difficulty
        boolean published
        string authorId FK "null for file-based scenarios"
    }

    SCENARIO_VERSION {
        string id PK
        string scenarioId FK
        int version "unique per scenario"
        string sourceHash "sha256 of scenario.yaml and template"
        json definition "validated scenario file"
    }

    ASSIGNMENT {
        string id PK
        string cohortId FK
        string scenarioId FK
        datetime dueAt
        boolean randomiseFaults
    }

    ATTEMPT {
        string id PK
        string userId FK
        string scenarioVersionId FK
        string assignmentId FK "null for self-started attempts"
        AttemptState state
        int seed "picks the randomised variant"
        int score
        datetime startedAt
        datetime endedAt
    }

    ATTEMPT_EVENT {
        bigint id PK
        string attemptId FK
        string type "tests.passed, incident.raised, ..."
        json payload
        datetime at
    }

    RUBRIC_RESULT {
        string id PK
        string attemptId FK
        string checkId UK "unique with attemptId"
        Skill skill
        int score
        int max
        string reason
    }

    HINT_USAGE {
        string id PK
        string attemptId FK
        int hintIndex UK "unique with attemptId"
        int penalty
        datetime at
    }

    BADGE {
        string id PK "stable slug such as clean-rollback"
        string name
        string description
    }

    USER_BADGE {
        string userId FK
        string badgeId FK
        string attemptId "which attempt earned it, optional, no FK constraint"
        datetime awardedAt "primary key is (userId, badgeId)"
    }

    REFRESH_TOKEN {
        string id PK
        string userId FK
        string tokenHash UK
        datetime expiresAt
    }

    PASSWORD_RESET_TOKEN {
        string id PK
        string userId FK
        string tokenHash UK
        datetime usedAt
    }

    FEEDBACK {
        string id PK
        string userId FK
        string scenarioSlug
        int rating "1 to 5"
    }
```

## The relationships that matter

| Relationship                             | Cardinality | What it means                                                               |
| ---------------------------------------- | ----------- | --------------------------------------------------------------------------- |
| `User` – `Cohort`                        | 1 : N       | An instructor owns classes; a class has exactly one owner.                  |
| `User` – `CohortMember` – `Cohort`       | N : M       | Membership is a join table with its own `joinedAt`.                         |
| `Cohort` – `Assignment`                  | 1 : N       | A class receives a scenario as an assignment, with an optional due date.    |
| `Scenario` – `ScenarioVersion`           | 1 : N       | Each publish is an immutable snapshot of `scenario.yaml`.                   |
| `ScenarioVersion` – `Attempt`            | 1 : N       | An attempt pins the version it started on, so later edits cannot change it. |
| `Assignment` – `Attempt`                 | 1 : N       | Optional: an attempt belongs to an assignment only when it came from one.   |
| `Attempt` – `AttemptEvent`               | 1 : N       | The timeline behind scoring, the debrief and the live workspace.            |
| `Attempt` – `RubricResult` / `HintUsage` | 1 : N       | One row per rubric check and per hint, unique per attempt.                  |
| `User` – `Badge`                         | N : M       | `UserBadge` records when a badge was awarded and by which attempt.          |

Two details worth knowing when reading the SQL: `AttemptEvent.id` is a `BIGINT` sequence rather than
a `cuid`, and `UserBadge.attemptId` is a plain column (no foreign key) so a badge survives the
deletion of the attempt that earned it.

Deletes cascade for anything owned by a learner or a class (deleting a `User` or `Cohort` removes
their attempts, events, scores and memberships), while `Scenario` rows referenced by attempts are
protected with `ON DELETE RESTRICT`, and `Scenario.authorId` is set to null instead of removing the
scenario.

## Regenerating the diagram

The PNG used in the report is exported from the block above:

```bash
pnpm dlx @mermaid-js/mermaid-cli -i docs/er-diagram.md -o docs/er-diagram.png
```

If the schema changes, update the diagram in the same pull request and re-export `docs/er-diagram.png`.
