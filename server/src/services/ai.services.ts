import { getDocument } from "pdfjs-dist";
import OpenAI from "openai";
import { getFile } from "./file-storage";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export const extractTextFromPDF = async (fileKey: string) => {
  try {
    const fileData = getFile(fileKey);
    if (!fileData) {
      throw new Error("File not found");
    }

    const fileBuffer = new Uint8Array(fileData);
    const pdf = await getDocument({ data: fileBuffer }).promise;
    
    let text = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map((item: any) => item.str).join(" ") + "\n";
    }
    return text;
  } catch (error) {
    console.log(error);
    throw new Error("Failed to extract text from PDF");
  }
};

export const detectContractType = async (contractText: string): Promise<string> => {
  const prompt = `
    Analyze the following contract text and determine the type of contract it is.
    Provide only the contract type as a single string (e.g., "Employment", "Non-Disclosure Agreement", "Sales", "Lease", etc.).
    Do not include any additional explanation or text.

    Contract text:
    ${contractText.substring(0, 2000)}
  `;

  const completion = await openai.chat.completions.create({
    model: "gpt-3.5-turbo",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
  });

  return completion.choices[0].message.content?.trim() || "Unknown";
};

export const analyzeContractWithAI = async (
  contractText: string,
  tier: "free" | "premium",
  contractType: string
) => {
  // Truncate contract text to fit within token limits
  // Roughly 1 token = 4 characters, so 12000 tokens ≈ 48000 characters
  const maxChars = 48000;
  const truncatedText = contractText.length > maxChars 
    ? contractText.substring(0, maxChars) + "\n\n[Document truncated due to length...]"
    : contractText;

  let prompt;
  if (tier === "premium") {
    prompt = `
    Analyze the following ${contractType} contract and provide:
    1. A list of at least 10 potential risks for the party receiving the contract, each with a brief explanation and severity level (low, medium, high).
    2. A list of at least 10 potential opportunities or benefits for the receiving party, each with a brief explanation and impact level (low, medium, high).
    3. A comprehensive summary of the contract, including key terms and conditions.
    4. Any recommendations for improving the contract from the receiving party's perspective.
    5. A list of key clauses in the contract.
    6. An assessment of the contract's legal compliance.
    7. A list of potential negotiation points.
    8. The contract duration or term, if applicable.
    9. A summary of termination conditions, if applicable.
    10. A breakdown of any financial terms or compensation structure, if applicable.
    11. Any performance metrics or KPIs mentioned, if applicable.
    12. A summary of any specific clauses relevant to this type of contract.
    13. An overall score from 1 to 100, with 100 being the highest.

    Format your response as a JSON object with the following structure:
    {
      "risks": [{"risk": "Risk description", "explanation": "Brief explanation", "severity": "low|medium|high"}],
      "opportunities": [{"opportunity": "Opportunity description", "explanation": "Brief explanation", "impact": "low|medium|high"}],
      "summary": "Comprehensive summary of the contract",
      "recommendations": ["Recommendation 1", "Recommendation 2", ...],
      "keyClauses": ["Clause 1", "Clause 2", ...],
      "legalCompliance": "Assessment of legal compliance",
      "negotiationPoints": ["Point 1", "Point 2", ...],
      "contractDuration": "Duration of the contract, if applicable",
      "terminationConditions": "Summary of termination conditions, if applicable",
      "overallScore": "Overall score from 1 to 100",
      "financialTerms": {
        "description": "Overview of financial terms",
        "details": ["Detail 1", "Detail 2", ...]
      },
      "performanceMetrics": ["Metric 1", "Metric 2", ...],
      "specificClauses": "Summary of clauses specific to this contract type"
    }

    Contract text:
    ${truncatedText}
      `;
  } else {
    prompt = `
    Analyze the following ${contractType} contract and provide:
    1. A list of at least 5 potential risks for the party receiving the contract, each with a brief explanation.
    2. A list of at least 5 potential opportunities or benefits for the receiving party, each with a brief explanation.
    3. A brief summary of the contract
    4. An overall score from 1 to 100, with 100 being the highest.

    Format your response as a JSON object with this structure:
    {
      "risks": [{"risk": "Risk description", "explanation": "Brief explanation"}],
      "opportunities": [{"opportunity": "Opportunity description", "explanation": "Brief explanation"}],
      "summary": "Brief summary of the contract",
      "overallScore": "Overall score from 1 to 100"
    }

    Contract text:
    ${truncatedText}
    `;
  }

  const completion = await openai.chat.completions.create({
    model: "gpt-3.5-turbo-16k",
    messages: [
      {
        role: "system",
        content: "You are a legal contract analyzer. Always respond with valid JSON only, no additional text."
      },
      {
        role: "user",
        content: prompt
      }
    ],
    temperature: 0.7,
  });

  let text = completion.choices[0].message.content || "{}";
  text = text.replace(/```json\n?|\n?```/g, "").trim();

  try {
    const analysis = JSON.parse(text);
    return analysis;
  } catch (error) {
    console.log("Error parsing JSON:", error);
    
    return {
      risks: [],
      opportunities: [],
      summary: "Error analyzing contract"
    };
  }
};