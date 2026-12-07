pipeline {
  agent any

  stages {

    stage('Deploy') {
      steps {
        sh '''
        set -e

        echo "Go to project directory"
        cd /home/yaaqin/apps/next-hotels

        echo "Pull latest code"
        git pull origin main

        echo "Build image (container lama tetap jalan selama build)"
        docker compose build

        echo "Swap ke container baru"
        docker compose up -d --remove-orphans

        echo "Bersihin image lama"
        docker image prune -f
        '''
      }
    }

  }

  post {
    success {
      echo "✅ Deploy success"
    }
    failure {
      echo "❌ Deploy failed"
    }
  }
}