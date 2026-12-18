# Jenkins Credential Inventory

No secret values belong in `Jenkinsfile`, job parameters, environment blocks,
Compose files, Git, build logs, or source control.

Create all credentials in **Jenkins -> Manage Jenkins -> Credentials -> System ->
Global credentials (unrestricted)**. For a stronger setup, use a folder or
pipeline-scoped credential domain and allow the Jenkins job access only to that
domain.

## Required credentials

| Jenkins credential ID | Type | Secret content | Used for |
|---|---|---|---|
| `notesapp-db-password` | Secret text | Django application's MySQL password | Application database connection and test database |
| `notesapp-db-root-password` | Secret text | Dedicated MySQL container root password | Initial test database container only |
| `notesapp-django-secret-key` | Secret text | A unique long random Django `SECRET_KEY` | Django application secret key |
| `docker-registry-credentials` | Username with password | Registry account or token and token password | Registry login and image publication |

The database username and database name are not secrets. The pipeline sets
`DB_USER=notesapp`, `DB_NAME=notesapp`, `DB_HOST=db`, and `DB_PORT=3306`.

## Generate secrets

Generate Django and database values independently. Do not reuse them.

For the Django secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

For random database passwords:

```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Store the application password in `notesapp-db-password` and use the same
value only when configuring the MySQL test service. Store the independent root
password in `notesapp-db-root-password`.

## Jenkins setup

1. Install and configure a Jenkins agent with Docker Engine and Docker Compose
   v2.
2. The pipeline uses `agent any`, so ensure Jenkins assigns a Linux agent with
   Docker access. It will not require a specific Jenkins label.
3. Grant only the Jenkins user/agent permission to use Docker as needed.
4. Confirm the agent has `git`, `curl`, `openssl`, and `docker compose`.
5. Add each credential above with the exact credential ID.
6. Add this repository and select `Jenkinsfile` as the Jenkinsfile path.
7. Protect the `main` branch and restrict who can run the publish parameter.
8. Do not add these credential IDs to Multibranch Branch discovery as ordinary
   environment variables.

## Publication

Publishing is disabled by default. To publish, run `main` with
`PUBLISH_IMAGE=true` and provide `REGISTRY_IMAGE`, including the registry host:

```text
registry.example.com/team/django-notes-app
```

The pipeline requires explicit approval and uses
`docker-registry-credentials`. It tags both the Jenkins build number and
`latest`.

## Rotation

Rotate Django and database credentials by replacing the Jenkins secret values.
The next build uses the new values. Rotate Docker registry credentials
independently. Prefer short-lived registry tokens and least-privilege repository
push permissions.

## Not stored as credentials

- `BUILD_NUMBER`, `BUILD_TAG`, and `COMPOSE_PROJECT_NAME` are Jenkins metadata.
- `DB_NAME`, `DB_USER`, `DB_HOST`, and `DB_PORT` are non-secret configuration.
- `REGISTRY_IMAGE` is a build parameter, not a credential.
- The application does not need a Jenkins SSH key for the current Compose setup.
