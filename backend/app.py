import os
from flask import Flask, request, jsonify
from flask_cors import CORS
from urllib.parse import unquote
from werkzeug.utils import secure_filename
from dotenv import load_dotenv

# --- Corrected LangChain Imports ---
from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_community.llms import Ollama

# --- New Imports for Modern LCEL Chains ---
from langchain.chains import create_retrieval_chain, create_history_aware_retriever
from langchain.chains.combine_documents import create_stuff_documents_chain
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.messages import HumanMessage, AIMessage


# --- Load Environment Variables ---
load_dotenv() 

# --- Folder Setup ---
UPLOAD_FOLDER = "uploads"
EMBED_FOLDER = "embeddings"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(EMBED_FOLDER, exist_ok=True)

app = Flask(__name__)
app.config["UPLOAD_FOLDER"] = UPLOAD_FOLDER
CORS(app)

# --- Global chain variables ---
qa_chain = None
current_model = None
chat_history = [] # Use a list to store history for LCEL chains

# --- Initialize components that DON'T change ---
embedding = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory=EMBED_FOLDER, embedding_function=embedding)
retriever = vectorstore.as_retriever(search_type="mmr", search_kwargs={"k": 5, "lambda_mult": 0.7})


def get_qa_chain(model_name, api_key):
    """
    Creates and returns a conversational RAG chain based on the selected LLM
    using the modern LCEL (LangChain Expression Language) approach.
    """
    llm = None
    if model_name == "gemini-1.5-flash":
        llm = ChatGoogleGenerativeAI(
            model="gemini-1.5-flash",
            temperature=0.3,
            google_api_key=api_key
        )
    elif model_name == "ollama-llama3":
        llm = Ollama(model="llama3")
    else:
        # Default to Gemini
        llm = ChatGoogleGenerativeAI(
            model="gemini-1.5-flash",
            temperature=0.3,
            google_api_key=api_key
        )

    # 1. Prompt for reformulating the question based on history
    rephrase_prompt = ChatPromptTemplate.from_messages([
        ("system", (
            "Given a chat history and the latest user question "
            "which might reference context in the chat history, "
            "formulate a standalone question which can be understood "
            "without the chat history. Do NOT answer the question, "
            "just reformulate it if needed and otherwise return it as is."
        )),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", "{input}"),
    ])
    
    history_aware_retriever = create_history_aware_retriever(
        llm, retriever, rephrase_prompt
    )

    # 2. Prompt for answering the question based on retrieved context
    qa_prompt = ChatPromptTemplate.from_messages([
        ("system", (
            "You are an assistant for question-answering tasks. "
            "Use the following pieces of retrieved context to answer "
            "the question. If you don't know the answer, just say "
            "that you don't know. Be concise."
            "\n\n"
            "Context: {context}"
        )),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", "{input}"),
    ])
    
    question_answer_chain = create_stuff_documents_chain(llm, qa_prompt)
    
    # 3. Combine them into the final RAG chain
    rag_chain = create_retrieval_chain(
        history_aware_retriever, question_answer_chain
    )
    
    return rag_chain


# --- Document Processing Function ---
def process_file(filepath):
    print(f"Processing file: {filepath}")
    if filepath.endswith(".pdf"):
        loader = PyPDFLoader(filepath)
    else:
        loader = TextLoader(filepath)
    docs = loader.load()
    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=100)
    chunks = splitter.split_documents(docs)
    
    # Add documents to Chroma
    vectorstore.add_documents(chunks)
    vectorstore.persist()
    print(f"Successfully embedded {len(chunks)} chunks.")

# --- Flask API Routes ---

@app.route("/models", methods=["GET"])
def list_models():
    """Lists the models available for the user to choose from."""
    available_models = ["gemini-1.5-flash", "ollama-llama3"]
    return jsonify({"models": available_models})


@app.route("/upload", methods=["POST"])
def upload_file():
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "No file uploaded"}), 400
    filename = secure_filename(file.filename)
    filepath = os.path.join(UPLOAD_FOLDER, filename)
    file.save(filepath)
    
    # Process and embed the file
    process_file(filepath)
    
    return jsonify({
        "message": f"{filename} uploaded and embedded successfully",
        "filename": filename
    }), 200

@app.route("/chat", methods=["POST"])
def chat():
    """Handles incoming chat messages and returns the RAG response."""
    global qa_chain, current_model, chat_history # Use the global chain and history

    data = request.get_json()
    question = data.get("message", "").strip()
    model_name = data.get("model", "gemini-1.5-flash")

    if not question:
        return jsonify({"error": "No message provided"}), 400

    gemini_api_key = os.getenv("GEMINI_API_KEY") 

    if not gemini_api_key and model_name.startswith("gemini"):
        print("Error: GEMINI_API_KEY not found in environment variables.")
        return jsonify({"error": "API key for Gemini is not configured."}), 500

    try:
        # Check if model changed, if so, re-initialize chain and clear history
        if qa_chain is None or current_model != model_name:
            print(f"Initializing new QA chain for model: {model_name}")
            qa_chain = get_qa_chain(model_name, gemini_api_key)
            current_model = model_name
            chat_history = [] # Clear history for the new model session
            
        # Invoke the chain with the input and the current chat history
        result = qa_chain.invoke({
            "input": question,
            "chat_history": chat_history
        })
        
        reply = result.get("answer", "").strip()

        # Update the global chat history
        chat_history.append(HumanMessage(content=question))
        chat_history.append(AIMessage(content=reply))

        sources = []
        # The new 'context' key holds the source documents
        if "context" in result:
            unique_sources = set()
            for doc in result["context"]:
                filename = os.path.basename(doc.metadata.get("source", "Unknown"))
                unique_sources.add(filename)
            sources = list(unique_sources)

        return jsonify({"reply": reply, "sources": sources})

    except Exception as e:
        print(f"An error occurred: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/uploaded-files", methods=["GET"])
def list_uploaded_files():
    """Endpoint to list the files currently in the UPLOAD_FOLDER."""
    try:
        files = os.listdir(UPLOAD_FOLDER)
        return jsonify({"files": files})
    except Exception as e:
        print(f"Error listing files: {e}")
        return jsonify({"error": str(e)}), 500


@app.route("/uploaded-files/<path:filename>", methods=["DELETE"])
def delete_file(filename):
    """
    Endpoint to delete a file from uploads AND its embeddings from Chroma.
    """
    safe_filename = secure_filename(unquote(filename))
    if not safe_filename:
        return jsonify({"error": "Invalid filename"}), 400

    try:
        filepath = os.path.join(UPLOAD_FOLDER, safe_filename)
        
        if os.path.exists(filepath):
            
            print(f"Deleting embeddings for: {filepath}")
            
            # Find document IDs in Chroma that match the source filepath
            ids_to_delete = vectorstore.get(where={"source": filepath})['ids']
            
            if ids_to_delete:
                print(f"Found {len(ids_to_delete)} chunks to delete.")
                vectorstore.delete(ids=ids_to_delete)
                vectorstore.persist() # Save the changes to the database
                print("Embeddings deleted.")
            else:
                print("No embeddings found for this file.")

            # Finally, delete the physical file
            os.remove(filepath)
            
            return jsonify({
                "message": f"'{safe_filename}' and its embeddings deleted successfully"
            }), 200
        else:
            return jsonify({"error": "File not found"}), 404
            
    except Exception as e:
        print(f"Error deleting file: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/")
def home():
    return "RAG Chatbot Backend (with Model Selection) is Running!"


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=9100, debug=True)