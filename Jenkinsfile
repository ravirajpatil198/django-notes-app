pipeline {
    agent any

    options {
        timestamps()
        ansiColor('xterm')
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timeout(time: 45, unit: 'MINUTES')
        skipDefaultCheckout(true)
    }

    parameters {
        booleanParam(
            name: 'PUBLISH_IMAGE',
            defaultValue: false,
            description: 'Publish the tested image only from main'
        )
        string(
            name: 'REGISTRY_IMAGE',
            defaultValue: '',
            description: 'Optional full image name, for example registry.example.com/team/django-notes-app'
        )
    }

    environment {
        COMPOSE_PROJECT_NAME = "notesapp-${BUILD_NUMBER}"
        IMAGE_TAG = "patilraviraj198/django-notes-app:${BUILD_TAG}"
        PROJECT_DIR = "."
        DB_NAME = 'notesapp'
        DB_USER = 'notesapp'
        DB_HOST = 'db'
        DB_PORT = '3306'
    }

    stages {
        stage('Checkout') {
            steps {
                cleanWs()      // Replaces [$class: 'WipeWorkspace']
                checkout scm   // Uses the Git settings from the Jenkins UI
                sh 'git status --porcelain'
            }
        }

        stage('Verify host') {
            steps {
                sh '''
                    set -eu
                    umask 077
                    cd "$PROJECT_DIR"
                    command -v docker >/dev/null 2>&1
                    command -v curl >/dev/null 2>&1
                    command -v openssl >/dev/null 2>&1
                    docker version >/dev/null
                    docker compose version >/dev/null
                    test -f docker-compose.yml
                    test -f Dockerfile
                '''
            }
        }

        stage('Validate configuration') {
            steps {
                withCredentials([
                    string(credentialsId: 'notesapp-db-password', variable: 'DB_PASSWORD'),
                    string(credentialsId: 'notesapp-db-root-password', variable: 'DB_ROOT_PASSWORD'),
                    string(credentialsId: 'notesapp-django-secret-key', variable: 'DJANGO_SECRET_KEY')
                ]) {
                    sh '''
                        set +x
                        umask 077
                        cd "$PROJECT_DIR"
                        export DB_PASSWORD
                        export DB_ROOT_PASSWORD
                        export DJANGO_SECRET_KEY
                        export DB_NAME=notesapp
                        export DB_USER=notesapp
                        export DB_HOST=db
                        export DB_PORT=3306
                        docker compose config --quiet
                    '''
                }
            }
        }

        stage('Build application image') {
            steps {
                sh '''
                    set -eu
                    umask 077
                    cd "$PROJECT_DIR"
                    DOCKER_BUILDKIT=1 docker build --pull --tag "$IMAGE_TAG" .
                '''
            }
        }

        stage('Test backend') {
            when {
                expression { return fileExists("${env.PROJECT_DIR}/docker-compose.yml") }
            }
            steps {
                withCredentials([
                    string(credentialsId: 'notesapp-db-password', variable: 'DB_PASSWORD'),
                    string(credentialsId: 'notesapp-db-root-password', variable: 'DB_ROOT_PASSWORD'),
                    string(credentialsId: 'notesapp-django-secret-key', variable: 'DJANGO_SECRET_KEY')
                ]) {
                    sh '''
                        set +x
                        umask 077
                        export DB_PASSWORD
                        export DB_ROOT_PASSWORD
                        export DJANGO_SECRET_KEY
                        export DEBUG=false
                        export ALLOWED_HOSTS=localhost,127.0.0.1
                        export CORS_ALLOWED_ORIGINS=
                        cd "$PROJECT_DIR"

                        cleanup() {
                            docker compose down -v --remove-orphans >/dev/null 2>&1 || true
                        }
                        trap cleanup EXIT

                        docker compose up -d --build db

                        i=0
                        until docker compose exec -T \
                            -e MYSQL_PWD="$DB_PASSWORD" \
                            db mysqladmin ping \
                            -h 127.0.0.1 \
                            -u "$DB_USER" \
                            --silent
                        do
                            i=$((i + 1))
                            if [ "$i" -ge 60 ]; then
                                docker compose logs db
                                exit 1
                            fi
                            sleep 2
                        done

                        docker compose up -d django_app nginx

                        i=0
                        until curl --fail --silent --show-error http://127.0.0.1/admin/ >/dev/null
                        do
                            i=$((i + 1))
                            if [ "$i" -ge 30 ]; then
                                docker compose logs django_app nginx
                                exit 1
                            fi
                            sleep 2
                        done

                        docker compose exec -T django_app python manage.py check --deploy
                        docker compose exec -T django_app python manage.py test --verbosity 2
                        docker compose exec -T django_app python manage.py makemigrations --check --dry-run
                    '''
                }
            }
        }

        stage('Test and build frontend') {
            steps {
                sh '''
                    set -eu
                    umask 077
                    cd "$PROJECT_DIR"
                    docker run --rm \
                        -v "$WORKSPACE/$PROJECT_DIR/mynotes:/app" \
                        -w /app \
                        node:18-alpine \
                        sh -eu -c '
                            npm ci --ignore-scripts
                            test_files="$(find src -type f \( -name "*.test.js" -o -name "*.test.jsx" -o -name "*.spec.js" -o -name "*.spec.jsx" \) -print)"
                            if [ -z "$test_files" ]; then
                                echo "ERROR: No frontend test files found under mynotes/src"
                                exit 1
                            fi
                            CI=true npm test -- --watchAll=false
                            npm audit --omit=dev --audit-level=high
                            npm run build
                        '
                '''
            }
        }

        stage('Approve publication') {
            when {
                allOf {
                    branch 'main'
                    expression { return params.PUBLISH_IMAGE }
                    expression { return params.REGISTRY_IMAGE?.trim() }
                }
            }
            steps {
                script {
                    def image = params.REGISTRY_IMAGE.trim()
                    def parts = image.split('/')
                    def validRepositoryPart = { String part ->
                        part ==~ /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/
                    }
                    def validHost = parts.size() >= 3 &&
                        parts[0] ==~ /^(?:localhost|[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::[0-9]+)?$/
                    def explicitRegistryHost = parts.size() >= 3 &&
                        (parts[0] == 'localhost' ||
                         parts[0].contains('.') ||
                         parts[0].contains(':'))

                    def validRepository = parts.size() >= 3 &&
                        parts.drop(1).every { String part -> validRepositoryPart(part) }

                    if (!validHost || !explicitRegistryHost || !validRepository) {
                        error('REGISTRY_IMAGE must use a valid explicit registry host and repository name')
                    }
                }
                input(
                    message: 'Publish the verified image to the selected registry?',
                    ok: 'Approve publication'
                )
            }
        }

        stage('Publish') {
            when {
                allOf {
                    branch 'main'
                    expression { return params.PUBLISH_IMAGE }
                    expression { return params.REGISTRY_IMAGE?.trim() }
                }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'docker-registry-credentials',
                        usernameVariable: 'REGISTRY_USERNAME',
                        passwordVariable: 'REGISTRY_PASSWORD'
                    )
                ]) {
                    sh '''
                        set -eu
                        umask 077

                        cd "$PROJECT_DIR"
                        registry_host="$(printf '%s' "$REGISTRY_IMAGE" | cut -d/ -f1)"
                        if ! printf '%s' "$REGISTRY_IMAGE" | grep -Eq '^[a-z0-9._-]+([:][0-9]+)?/';
                        then
                            echo 'REGISTRY_IMAGE must include an explicit registry host'
                            exit 1
                        fi

                        trap 'docker logout "$registry_host" >/dev/null 2>&1 || true' EXIT
                        printf '%s' "$REGISTRY_PASSWORD" |
                            docker login --username "$REGISTRY_USERNAME" --password-stdin "$registry_host"

                        docker tag "$IMAGE_TAG" "$REGISTRY_IMAGE:$BUILD_NUMBER"
                        docker tag "$IMAGE_TAG" "$REGISTRY_IMAGE:latest"
                        docker push "$REGISTRY_IMAGE:$BUILD_NUMBER"
                        docker push "$REGISTRY_IMAGE:latest"
                    '''
                }
            }
        }
    }

    post {
        always {
            sh '''
                set +e
                cd "$WORKSPACE"
                if command -v docker >/dev/null 2>&1; then
                    container_ids="$(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" 2>/dev/null)"
                    if [ -n "$container_ids" ]; then
                        docker rm -f $container_ids >/dev/null 2>&1
                    fi
                    volume_ids="$(docker volume ls -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" 2>/dev/null)"
                    if [ -n "$volume_ids" ]; then
                        docker volume rm $volume_ids >/dev/null 2>&1
                    fi
                fi
                if [ -n "${IMAGE_TAG:-}" ]; then
                    docker image rm -f "$IMAGE_TAG" >/dev/null 2>&1
                fi
            '''
        }
        failure {
            sh '''
                set +e
                cd "$WORKSPACE"
                if command -v docker >/dev/null 2>&1; then
                    for container in $(docker ps -aq --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME"); do
                        docker ps --all --filter "id=$container" --format 'container {{.Names}} {{.Status}}'
                        docker logs --tail=100 "$container" 2>&1
                    done
                fi
            '''
        }
    }
}
