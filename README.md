🏢 Smart Hybrid Office Seat Booking & Dynamic Occupancy Optimization System

A production-ready web-based seat booking system designed for hybrid workplaces to efficiently manage limited office seating capacity while enforcing structured attendance policies and strict time-based booking constraints.

This system dynamically optimizes seat utilization, prevents misuse, and safely handles concurrent booking requests in a real corporate environment.

🚀 Key Features

🔁 Dynamic 2-Week Hybrid Rotation Engine

👥 80 Employees structured into 2 Batches (5 Squads each)

🪑 50 Total Seats (40 Operational + 10 Initial Floater)

⏱ Floater Booking allowed only after 3:00 PM

🌙 Seat Release allowed only until 11:00 PM (previous day)

🔄 Dynamic conversion of released designated seats into floater seats

⚡ Real-time seat availability tracking

🔐 Secure authentication & backend validation

🛑 Concurrency-safe atomic booking transactions

🚫 One-seat-per-employee-per-day enforcement

📊 Booking history & audit logging

🧠 Core System Highlights

Automatic week-cycle detection (Week 1 / Week 2 repeating model)

Strict server-time-based policy enforcement

Prevention of overbooking using transactional logic

Dynamic floater seat recalculation per date

No permanent seat assignment (open seating model)

Enterprise-ready concurrency handling

🎯 Objective

To maximize seat occupancy, enforce fair access, and provide a scalable hybrid workforce seat management solution suitable for real-world deployment.

🛠 Tech Stack

Frontend: React

Backend: (Your backend choice)

Database: (Your database choice)

▶️ How to Run the Project

Follow these steps to run the project locally:

1️⃣ Clone the repository

git clone <repository-url>

2️⃣ Navigate to the project folder

cd <project-folder-name>

3️⃣ Make sure you are inside the main project directory.

4️⃣ Open the terminal inside the project folder and run:

npm run dev

5️⃣ The development server will start, and the application will run locally.
