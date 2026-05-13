# backend_core/run_server.py
import os
import sys
from waitress import serve
from django.core.wsgi import get_wsgi_application

def main():
    # Set the Django settings module
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend_core.settings')
    
    # Initialize the application
    application = get_wsgi_application()
    
    print("Starting Resume Blast background engine on port 8000...")
    
    # Serve the app using Waitress
    serve(application, host='127.0.0.1', port=8000)

if __name__ == '__main__':
    main()