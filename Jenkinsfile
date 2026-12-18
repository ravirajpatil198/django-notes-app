pipeline {
    agent any {
        
        stages {
            stage(checkout) {
                git branch: 'main', url: 'https://github.com/ravirajpatil198/django-notes-app.git'
            }
            stage('Build') {
                steps {
                    docker compose -d -build 
                }
            }         
         
         
         }
     }  
 }