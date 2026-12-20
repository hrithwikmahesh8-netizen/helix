"""Generates FICTIONAL sample resumes (DOCX) used by the seed script and tests.
Run:  python make_samples.py     (needs: pip install python-docx pillow)
All people, emails and phone numbers are invented."""
from docx import Document
from docx.shared import Pt
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), "resumes")
os.makedirs(OUT, exist_ok=True)

def build(fname, name, contact, summary, education, skills, projects, experience, certs, extras=None, links=""):
    d = Document()
    st = d.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(11)
    d.add_paragraph(name).runs[0].bold = True
    d.add_paragraph(contact)
    if links: d.add_paragraph(links)
    def sec(title, lines, bullets=False):
        if not lines: return
        p = d.add_paragraph(); r = p.add_run(title); r.bold = True
        for l in lines:
            d.add_paragraph(l, style="List Bullet" if bullets and not l.startswith("§") else None) if not l.startswith("§") else d.add_paragraph(l[1:])
    sec("Summary", [summary] if summary else [])
    sec("Education", education)
    sec("Skills", skills)
    sec("Projects", projects, bullets=True)
    sec("Experience", experience, bullets=True)
    sec("Certifications", certs, bullets=True)
    if extras: sec("Achievements", extras, bullets=True)
    d.save(os.path.join(OUT, fname))

build("aarav_menon.docx", "Aarav Menon", "aarav.menon@example.com | +91 90000 10001 | Kochi, Kerala",
 "Final-year B.Tech CSE student building full-stack web applications with React, Node.js and MySQL.",
 ["B.Tech Computer Science and Engineering, Demo Institute of Technology, 2022 - 2026, CGPA: 8.4/10", "Higher Secondary (CBSE), Demo Public School, 2022, 92%"],
 ["Languages: JavaScript, TypeScript, Python, Java, SQL", "Frameworks: React, Node.js, Express, Tailwind CSS, Redux", "Databases & Tools: MySQL, MongoDB, Git, GitHub, Docker, Postman, REST API, JWT"],
 ["§Campus Event Manager", "Built a full-stack event portal with React, Express and MySQL used by 400+ students.", "Implemented JWT authentication and role-based access, reducing manual registration work by 60%.", "§Expense Tracker API", "Designed a REST API with Node.js and MongoDB; wrote 35 unit tests with Jest.", "Deployed with Docker and GitHub Actions CI/CD pipeline."],
 ["§Web Development Intern, Example Soft Labs (Jun 2025 - Aug 2025)", "Developed 6 reusable React components, improving page load time by 30%.", "Collaborated with a team of 5 in an Agile workflow using Git and Jira."],
 ["Meta Front-End Developer Certificate (Example Learning), 2024", "MongoDB Basics for Developers, 2024"],
 ["Winner, Demo Institute Hackathon 2025", "Solved 300+ problems on coding platforms (Data Structures and Algorithms)"],
 "github.com/aarav-demo | linkedin.com/in/aarav-demo")

build("diya_nair.docx", "Diya Nair", "diya.nair@example.com | +91 90000 10002 | Thiruvananthapuram, Kerala",
 "Machine learning enthusiast with hands-on experience in NLP and computer vision projects.",
 ["B.Tech Computer Science and Engineering, Demo Institute of Technology, 2022 - 2026, CGPA: 9.1/10"],
 ["Languages: Python, C++, SQL", "ML/AI: Machine Learning, Deep Learning, TensorFlow, PyTorch, scikit-learn, Pandas, NumPy, NLP, OpenCV, spaCy, TF-IDF", "Tools: Git, Jupyter, Docker, Linux, Flask, FastAPI"],
 ["§Resume Screening Engine", "Built an NLP pipeline using spaCy and TF-IDF cosine similarity to rank 500+ resumes with 88% agreement with manual screening.", "Exposed the model through a Flask API and deployed with Docker.", "§Plant Disease Detector", "Trained a CNN with TensorFlow on 20,000 images achieving 94% accuracy.", "Optimised inference time by 40% using model quantisation."],
 ["§Research Intern, Demo AI Lab (May 2025 - Jul 2025)", "Analysed 10 GB of text data with Pandas and scikit-learn and presented findings to a team of 8.", "Automated data cleaning scripts, reducing preparation time by 50%."],
 ["Deep Learning Specialisation (Example Learning), 2024", "Machine Learning with Python Certificate, 2023"],
 ["Published a paper on semantic resume matching at a student conference, 2025"],
 "github.com/diya-demo | linkedin.com/in/diya-demo")

build("rohan_das.docx", "Rohan Das", "rohan.das@example.com | +91 90000 10003 | Kakkanad, Kochi",
 "Electronics student focused on embedded systems and robotics.",
 ["B.Tech Electronics and Communication Engineering, Demo Institute of Technology, 2022 - 2026, CGPA: 7.2/10"],
 ["Languages: C, C++, Python, Embedded C", "Hardware: Arduino, ESP32, Raspberry Pi, Microcontrollers, IoT, MQTT, Robotics", "Tools: Git, Linux, OpenCV"],
 ["§Voice Interactive Reception Robot", "Built a Raspberry Pi robot with face recognition using OpenCV and offline voice commands.", "Integrated an ESP32 display controller over MQTT; handled 20+ commands.", "§Smart Irrigation System", "Designed an IoT soil-moisture controller with ESP32 reducing water use by 25%."],
 ["§Embedded Intern, Demo Robotics (Jun 2025 - Jul 2025)", "Wrote firmware for STM32 microcontrollers and tested 12 sensors."],
 ["Embedded Systems Fundamentals, 2024"], None, "github.com/rohan-demo")

build("meera_pillai.docx", "Meera Pillai", "meera.pillai@example.com",
 "", ["B.Tech CSE, Demo College, 2025, 6.4"],
 [], ["§Library app", "I made a library app.", "I worked on a website for college."], [], [])

build("karthik_iyer.docx", "Karthik Iyer", "karthik.iyer@example.com | +91 90000 10005 | Kozhikode",
 "Java developer with strong fundamentals in OOP, SQL and Spring Boot.",
 ["B.Tech Information Technology, Demo Institute of Technology, 2022 - 2026, CGPA: 7.8/10"],
 ["Languages: Java, SQL, JavaScript, Python", "Backend: Spring Boot, REST API, Microservices, MySQL, PostgreSQL, Hibernate", "Tools: Git, Docker, Maven, Postman, JUnit, Linux"],
 ["§Online Banking System", "Developed a Spring Boot and MySQL application supporting 8 transaction types.", "Wrote 40 JUnit tests and achieved 85% code coverage.", "§Inventory Microservices", "Designed 3 microservices communicating over REST with Docker Compose."],
 ["§Software Intern, Example Systems (Jun 2025 - Aug 2025)", "Implemented 5 REST endpoints and optimised SQL queries, cutting response time by 35%."],
 ["Oracle Java SE Foundations, 2024"], ["Smart India Hackathon internal round finalist, 2024"], "github.com/karthik-demo | linkedin.com/in/karthik-demo")

build("sneha_thomas.docx", "Sneha Thomas", "sneha.thomas@example.com | +91 90000 10006 | Ernakulam",
 "Aspiring data analyst skilled in SQL, Python and dashboarding.",
 ["B.Tech Computer Science and Engineering, Demo Institute of Technology, 2022 - 2026, CGPA: 8.0/10"],
 ["Languages: Python, SQL, R", "Analytics: Pandas, NumPy, Excel, Power BI, Tableau, Data Visualization, Statistics, Data Analysis", "Tools: Git, Jupyter, MySQL"],
 ["§Sales Dashboard", "Built a Power BI dashboard on 50,000 rows of retail data that highlighted a 12% revenue leak.", "§Student Performance Analysis", "Cleaned and analysed data with Pandas; presented insights to 30 faculty members."],
 ["§Data Analyst Intern, Demo Analytics (Jan 2026 - Mar 2026)", "Automated 4 weekly Excel reports with Python, saving 6 hours per week."],
 ["Google Data Analytics Certificate (Example Learning), 2025"], None, "linkedin.com/in/sneha-demo")

# Scanned (image-only) PDF to exercise the "OCR required" path
img = Image.new("RGB", (1240, 1754), "white")
dr = ImageDraw.Draw(img)
for i in range(40): dr.rectangle((100, 120 + i * 36, 1100 - (i * 7) % 300, 140 + i * 36), fill=(30, 30, 30))
img.save(os.path.join(OUT, "scanned_image_only.pdf"), "PDF", resolution=150)
print("Sample resumes written to", OUT)
