// src/components/MindMap.jsx
import React, { useState, useMemo, useCallback } from "react";
import ReactFlow, {
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
} from "reactflow";
import "reactflow/dist/style.css";

const MindMap = ({ result = [], tasks = [] }) => {
  // Sidebar state
  const [selectedNode, setSelectedNode] = useState(null);

  // Build nodes + edges
  const initialNodes = useMemo(() => {
    let nodes = [];
    let edges = [];
    let id = 1;

    result.forEach((msg, idx) => {
      const nodeId = `node-${id++}`;
      nodes.push({
        id: nodeId,
        data: { label: `${msg.role === "user" ? "Q" : "A"}: ${msg.content}` },
        position: { x: Math.random() * 400, y: idx * 80 },
        style: {
          background: msg.role === "user" ? "#3b82f6" : "#1e293b",
          color: "#fff",
          padding: 10,
          borderRadius: 8,
          fontSize: 12,
        },
        fullText: msg.content,
        nodeType: msg.role === "user" ? "Question" : "Answer",
      });
      if (idx > 0) {
        edges.push({
          id: `edge-${id++}`,
          source: nodes[idx - 1].id,
          target: nodeId,
          animated: true,
          style: { stroke: "#10b981" },
        });
      }
    });

    tasks.forEach((task, idx) => {
      const taskId = `task-${id++}`;
      nodes.push({
        id: taskId,
        data: { label: `Task: ${task}` },
        position: { x: Math.random() * 400, y: result.length * 80 + idx * 60 },
        style: {
          background: "#f59e0b",
          color: "#000",
          padding: 10,
          borderRadius: 8,
          fontSize: 12,
        },
        fullText: task,
        nodeType: "Task",
      });
      if (result.length > 0) {
        edges.push({
          id: `edge-${id++}`,
          source: nodes[result.length - 1].id,
          target: taskId,
          animated: false,
          style: { stroke: "#f59e0b" },
        });
      }
    });

    return nodes;
  }, [result, tasks]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  // Node click handler
  const onNodeClick = useCallback((_, node) => {
    setSelectedNode(node);
  }, []);

  return (
    <div className="flex w-full h-full bg-gray-900 text-white">
      {/* Graph */}
      <div className="flex-1 h-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          fitView
        >
          <MiniMap />
          <Controls />
          <Background />
        </ReactFlow>
      </div>

      {/* Sidebar */}
      {selectedNode && (
        <div className="w-80 bg-gray-800 p-4 border-l border-gray-700">
          <h2 className="text-lg font-bold mb-2">Node Details</h2>
          <p className="text-sm text-gray-400 mb-1">
            <strong>Type:</strong> {selectedNode.nodeType}
          </p>
          <p className="text-sm text-gray-400 mb-1">
            <strong>ID:</strong> {selectedNode.id}
          </p>
          <p className="mt-3 text-sm">{selectedNode.fullText}</p>

          <button
            onClick={() => setSelectedNode(null)}
            className="mt-4 px-3 py-1 bg-red-500 rounded hover:bg-red-600"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
};

export default MindMap;
