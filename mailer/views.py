import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.application import MIMEApplication
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
import google.generativeai as genai
import PyPDF2
import io

class BulkEmailSenderView(APIView):
    def post(self, request):
        # 1. Extract credentials and global payload
        sender_email = request.data.get('sender_email')
        app_password = request.data.get('app_password')
        subject = request.data.get('subject')
        body_template = request.data.get('body')
        resume = request.FILES.get('resume')
        
        # 2. Extract SINGLE target data
        recipient_email = request.data.get('recipient_email')
        recipient_name = request.data.get('recipient_name', 'there')
        recipient_company = request.data.get('recipient_company', 'your company')

        if not all([sender_email, app_password, subject, body_template, recipient_email, resume]):
            return Response({"error": "Missing required fields"}, status=status.HTTP_400_BAD_REQUEST)

        # Validate the single email
        try:
            validate_email(recipient_email)
        except ValidationError:
            return Response({"error": "Invalid email format"}, status=status.HTTP_400_BAD_REQUEST)

        # 3. Connect, Build, and Send
        try:
            server = smtplib.SMTP('smtp.gmail.com', 587)
            server.starttls()
            server.login(sender_email, app_password)
            
            # Inject personalization
            personalized_body = body_template.replace('{name}', recipient_name).replace('{company}', recipient_company)
            
            msg = MIMEMultipart()
            msg['From'] = sender_email
            msg['To'] = recipient_email
            msg['Subject'] = subject
            msg.attach(MIMEText(personalized_body, 'plain'))
            
            resume_content = resume.read()
            part = MIMEApplication(resume_content, Name=resume.name)
            part['Content-Disposition'] = f'attachment; filename="{resume.name}"'
            msg.attach(part)
            
            server.send_message(msg)
            server.quit()
            
            return Response({"message": f"Successfully sent to {recipient_email}"}, status=status.HTTP_200_OK)
            
        except Exception as e:
            # If Google or the SMTP server throws an error, it gets sent directly back to React
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
    pass

    class GenerateEmailDraftView(APIView):
        def post(self, request):
            api_key = request.data.get('gemini_api_key')
            resume = request.FILES.get('resume')

            if not api_key or not resume:
                return Response({"error": "API Key and Resume PDF are required"}, status=status.HTTP_400_BAD_REQUEST)

            try:
                # 1. Extract Text from the PDF in memory
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(resume.read()))
                extracted_text = ""
                for page in pdf_reader.pages:
                    extracted_text += page.extract_text() + "\n"

                if not extracted_text.strip():
                    return Response({"error": "Could not extract text from this PDF. It might be an image."}, status=status.HTTP_400_BAD_REQUEST)

                # 2. Configure the Gemini Brain
                genai.configure(api_key=api_key)
                model = genai.GenerativeModel('gemini-1.5-flash') # Flash is the fastest and cheapest for text

                # 3. The Master Prompt
                prompt = f"""
                You are an expert career coach writing a cold email for a university student applying for an industrial attachment / internship.
                Read the following resume data and write a professional, punchy, 3-paragraph email.
                
                CRITICAL RULES:
                - Do NOT use brackets like [Insert Name] except for exactly two tags: {{name}} and {{company}}.
                - Start the email with "Hi {{name}},"
                - Mention {{company}} naturally in the first paragraph.
                - Highlight 1 or 2 impressive technical projects or skills specifically found in the resume.
                - Provide a concise Subject Line on the very first line, prefixed with "SUBJECT: ".
                - Provide the email body starting on the next line.

                RESUME DATA:
                {extracted_text}
                """

                # 4. Generate and Parse
                response = model.generate_content(prompt)
                output = response.text.strip().split('\n', 1)
                
                subject_line = output[0].replace('SUBJECT:', '').strip()
                body_text = output[1].strip() if len(output) > 1 else ""

                return Response({
                    "subject": subject_line,
                    "body": body_text
                }, status=status.HTTP_200_OK)

            except Exception as e:
                return Response({"error": f"AI Generation Failed: {str(e)}"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
