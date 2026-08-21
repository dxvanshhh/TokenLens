# TokenLens

TokenLens is a client-side web application designed for LLM observability and API telemetry. It provides real-time monitoring of large language model (LLM) token consumption and financial costs, allowing developers to track and optimize their API usage efficiently.

## Overview

Built with a focus on capturing request-level metadata from inference APIs like Groq, TokenLens utilizes a stateless architecture to calculate costs and visualize usage patterns. It is designed with a clean, monochromatic interface to deliver telemetry data clearly and concisely, making it highly suitable for academic evaluation and professional deployment.

## Key Features

* **Real-Time Monitoring:** Track LLM token consumption instantly as requests are made.
* **Cost Calculation:** Automatically calculate the financial cost of API usage based on specific inference models.
* **Stateless Architecture:** Efficient, client-side processing focused on request-level data without heavy backend dependencies.
* **Monochromatic Dashboard:** A clean, distraction-free user interface tailored for analyzing telemetry and usage patterns.

## Tech Stack

* **Frontend:** React, JavaScript, Tailwind CSS
* **API Integration:** Groq API (and scalable to other LLM providers)

## Installation and Setup

1. Clone the repository:
   ```bash
   git clone [https://github.com/dxvanshhh/TokenLens.git](https://github.com/dxvanshhh/TokenLens.git)
