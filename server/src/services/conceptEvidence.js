import { parse } from '@babel/parser';

const react = 'React';
export const concepts = [
  ['state', react, 'State with useState', 'What value does this state hold, and what happens when its setter runs?', ['state', 'setter|update|setstate', 'render|re-render'], 'Build a filter whose state updates the visible list.'],
  ['effects', react, 'Effects with useEffect', 'When does this effect run, and when would it need cleanup?', ['effect', 'dependency|dependencies|array', 'cleanup|unsubscribe|abort'], 'Add a data-fetching effect with dependencies and cleanup.'],
  ['context', react, 'Context', 'Which value comes from context, and how does a provider make it available here?', ['provider', 'context', 'value|consumer'], 'Share a setting through a provider and read it with useContext.'],
  ['refs', react, 'Refs with useRef', 'What does this ref store, and how is changing it different from setting state?', ['current|reference|dom', 'persist|retain|mutable', 'render|re-render'], 'Use a ref to focus an input and explain why it persists across renders.'],
  ['memo', react, 'Memoization', 'What does this memoization retain, and when is it recalculated or replaced?', ['memo|cache|reuse', 'dependency|dependencies', 'render|re-render'], 'Memoize a derived list or callback and explain its dependencies.'],
  ['forms', react, 'Controlled inputs', 'Where does the input value come from, and how does an edit update it?', ['value|checked', 'onchange|change event', 'state|setter|update'], 'Bind an input value to state and update it in the change handler.'],
  ['routing', react, 'Client-side routing', 'How does this code map a URL to a view or navigate between views?', ['route|path|url', 'component|view|element', 'navigation|navigate|router|link'], 'Add two routes and navigate between them with React Router.'],
  ['props', react, 'Component composition with props', 'Which data enters this component, and how does it affect the rendered output?', ['prop|props', 'parent|caller', 'render|output|display'], 'Extract a component with props and reuse it in two views.'],
  ['lists', react, 'List rendering with keys', 'How does this list render, and what makes a good key when rows change?', ['map|array|list', 'key', 'stable|unique|identity'], 'Render a filtered collection with stable keys.'],
  ['async', 'JavaScript', 'Async functions and await', 'What does this code wait for, and how would a rejected promise reach its caller?', ['promise|async', 'await|wait', 'reject|catch|error'], 'Fetch data with async/await and handle success and failure.'],
  ['api', 'Express.js', 'Express request handling', 'Which HTTP method and path are handled here, and how does the handler respond?', ['method|get|post|put|patch|delete', 'path|route', 'response|res|status|json'], 'Add an Express route with validated input and explicit status codes.'],
  ['prisma', 'Prisma ORM', 'Prisma queries', 'Which operation runs here, and what controls which records it reads or changes?', ['query|find|create|update|delete', 'model|record|database', 'filter|where|data'], 'Add a Prisma query that filters by an explicit field.']
].map(([id, skill, label, question, topics, practice]) => ({ id, skill, label, question, topics, practice }));

const hookConcept = {
  useState: 'state', useEffect: 'effects', useLayoutEffect: 'effects', useContext: 'context',
  useRef: 'refs', useMemo: 'memo', useCallback: 'memo'
};
const routerPackages = new Set(['react-router', 'react-router-dom']);
const extensions = /\.(?:[cm]?js|jsx|tsx?|vue|py|java|sql|html|css|cpp|cc|cxx|h|hpp)$/i;
const excluded = /(^|\/)(?:[._][^/]*|node_modules|dist|build|vendor|coverage|out|target|fixtures?|examples?|demos?|tests?|__tests__|specs?)(?:\/|$)|(?:^|\/)(?:[^/]+\.(?:test|spec|min|config|stories|setup)\.[^/]+|(?:test|spec)[A-Z][^/]+|test_[^/]+|[^/]+_test\.py)$/i;

export function isEvidencePath(path) {
  return !excluded.test(path) && (extensions.test(path) || /(^|\/)Dockerfile$/i.test(path));
}

function walk(node, visit) {
  if (!node?.type) return;
  visit(node);
  for (const [key, child] of Object.entries(node)) {
    if (['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra', 'tokens', 'errors'].includes(key)) continue;
    if (Array.isArray(child)) {
      for (const item of child) walk(item, visit);
    } else if (child && typeof child === 'object') {
      walk(child, visit);
    }
  }
}

const identifier = (node) => node?.type === 'Identifier' ? node.name : undefined;
const jsxName = (node) => node?.type === 'JSXIdentifier' ? node.name : undefined;
const member = (node) => node?.type === 'MemberExpression' && !node.computed ? identifier(node.property) : undefined;

const librarySkills = new Map([
  ['@prisma/client', 'Prisma ORM'], ['mongoose', 'MongoDB'], ['mongodb', 'MongoDB'],
  ['pg', 'PostgreSQL'], ['mysql2', 'MySQL'], ['redis', 'Redis'], ['ioredis', 'Redis'],
  ['jsonwebtoken', 'JWT & Web Security'], ['bcrypt', 'Cryptographic Hashing'], ['bcryptjs', 'Cryptographic Hashing']
]);

export function inspectSource(path, source, { reactJsx = false } = {}) {
  const findings = { skills: {}, concepts: {} };
  const lines = source.split('\n');
  const cite = (bucket, name, node) => {
    const line = node?.loc?.start.line || 1;
    bucket[name] ??= { path, line, code: (lines[line - 1] || '').trim().slice(0, 200) };
  };
  const skill = (name, node) => cite(findings.skills, name, node);
  const concept = (id, node) => cite(findings.concepts, id, node);

  if (!/\.(?:[cm]?js|jsx|tsx?)$/i.test(path)) {
    const signatures = [
      [/\.java$/i, /\b(?:class|interface|record)\s+\w+/, 'Java'],
      [/\.py$/i, /^\s*(?:def|class|import|from)\s+\w/m, 'Python'],
      [/\.sql$/i, /^\s*(?:SELECT|CREATE TABLE|INSERT INTO|UPDATE|ALTER TABLE)\b/im, 'SQL'],
      [/\.html$/i, /<(?:html|main|body|section|div)\b/i, 'HTML5'],
      [/\.css$/i, /^[^{}@\n]+\s*\{[^{}]*[\w-]+\s*:/m, 'CSS3'],
      [/\/?Dockerfile$/i, /^\s*FROM\s+\S+/mi, 'Docker'],
      [/\.(?:cpp|cxx|cc|hpp)$/i, /^\s*#include\b|\bstd::/m, 'C++'],
      [/\.vue$/i, /<template(?:\s[^>]*)?>[\s\S]+<\/template>/, 'Vue.js']
    ];
    for (const [extension, signature, name] of signatures) {
      const match = extension.test(path) && source.match(signature);
      if (match) skill(name, { loc: { start: { line: source.slice(0, match.index).split('\n').length } } });
    }
    return findings;
  }

  let program;
  try {
    const plugins = /\.tsx?$/.test(path) ? ['typescript'] : [];
    if (!/\.ts$/.test(path)) plugins.push('jsx');
    program = parse(source, { sourceType: 'unambiguous', plugins }).program;
  } catch {
    return null;
  }
  if (!program.body.length) return findings;
  skill(/\.tsx?$/.test(path) ? 'TypeScript' : 'JavaScript', program.body[0]);
  const imports = new Map();
  const expressApps = new Set();
  const prismaClients = new Set();
  let hasReact = reactJsx && !/@jsxImportSource\s+(?!react\b)\S+/.test(source);
  const arrowComponents = new Set();

  for (const node of program.body) {
    if (node.type === 'ImportDeclaration' && node.importKind !== 'type') {
      const pkg = node.source.value;
      for (const binding of node.specifiers) {
        if (binding.importKind !== 'type') imports.set(binding.local.name, { pkg, imported: binding.imported?.name || '*' });
      }
      if (/^(?:react|react-dom)(?:\/|$)/.test(pkg) || routerPackages.has(pkg)) hasReact = true;
      if (/^next(?:\/|$)/.test(pkg)) {
        hasReact = true;
        skill('Next.js', node);
      }
      if (pkg.startsWith('node:')) skill('Node.js', node);
    }
    if (node.type !== 'VariableDeclaration') continue;
    for (const binding of node.declarations) {
      const pkg = binding.init?.callee?.name === 'require' && binding.init.arguments[0]?.value;
      if (typeof pkg !== 'string') continue;
      if (pkg === 'react' || pkg === 'react-dom') hasReact = true;
      if (binding.id.name) imports.set(binding.id.name, { pkg, imported: '*' });
      for (const property of binding.id.properties || []) {
        if (property.value?.name) imports.set(property.value.name, { pkg, imported: property.key.name });
      }
    }
  }

  const importedCall = (callee) => {
    const direct = imports.get(identifier(callee));
    const namespace = imports.get(identifier(callee?.object));
    return direct || (namespace?.imported === '*' && member(callee) ? { pkg: namespace.pkg, imported: member(callee) } : undefined);
  };

  walk(program, (node) => {
    if (node.type !== 'VariableDeclarator' || !identifier(node.id)) return;
    if (/^[A-Z]/.test(node.id.name) && ['FunctionExpression', 'ArrowFunctionExpression'].includes(node.init?.type)) {
      arrowComponents.add(node.init);
    }
    const call = importedCall(node.init?.callee);
    if (node.init?.type === 'CallExpression' && call?.pkg === 'express' && ['*', 'Router'].includes(call.imported)) {
      expressApps.add(node.id.name);
      skill('Express.js', node);
      skill('Node.js', node);
    }
    if (node.init?.type === 'NewExpression' && call?.pkg === '@prisma/client' && call.imported === 'PrismaClient') {
      prismaClients.add(node.id.name);
      skill('Prisma ORM', node);
    }
  });

  walk(program, (node) => {
    if (node.type === 'MemberExpression' || node.type === 'NewExpression' || node.type === 'CallExpression') {
      const binding = importedCall(node.callee || node);
      if (librarySkills.has(binding?.pkg)) skill(librarySkills.get(binding.pkg), node);
      if (binding?.pkg === 'react-dom' || binding?.pkg === 'react-dom/client') skill(react, node);
    }
    if (node.type === 'JSXOpeningElement') {
      if (hasReact) skill(react, node);
      const name = jsxName(node.name);
      const binding = imports.get(name);
      if (routerPackages.has(binding?.pkg) && ['Route', 'Routes', 'RouterProvider', 'Link', 'NavLink'].includes(binding.imported)) {
        skill(react, node);
        concept('routing', node);
      }
      if (hasReact && ['input', 'select', 'textarea'].includes(name)) {
        const attributes = new Set(node.attributes.filter(attr => attr.value?.type === 'JSXExpressionContainer').map(attr => jsxName(attr.name)));
        if ((attributes.has('value') || attributes.has('checked')) && attributes.has('onChange')) concept('forms', node);
      }
    }

    if (node.type === 'AwaitExpression' && findings.skills.JavaScript) concept('async', node);

    if (hasReact && (arrowComponents.has(node) || (node.type === 'FunctionDeclaration' && /^[A-Z]/.test(node.id?.name || ''))) && node.params.length) {
      let returnsJsx = ['JSXElement', 'JSXFragment'].includes(node.body.type);
      walk(node.body, (child) => {
        if (child.type === 'ReturnStatement' && ['JSXElement', 'JSXFragment'].includes(child.argument?.type)) returnsJsx = true;
      });
      if (returnsJsx) concept('props', node);
    }

    if (node.type !== 'CallExpression') return;
    const call = importedCall(node.callee);
    if (call?.pkg === 'react' && hookConcept[call.imported]) {
      skill(react, node);
      concept(hookConcept[call.imported], node);
    }
    if (routerPackages.has(call?.pkg) && ['useNavigate', 'useParams', 'createBrowserRouter', 'useLocation'].includes(call.imported)) {
      skill(react, node);
      concept('routing', node);
    }
    const method = member(node.callee);
    const object = node.callee?.object;
    if (expressApps.has(identifier(object)) && ['get', 'post', 'put', 'patch', 'delete', 'use', 'all'].includes(method)) concept('api', node);
    if (prismaClients.has(identifier(object?.object)) && /^(find|create|update|delete|count|upsert|aggregate)/.test(method || '')) concept('prisma', node);
    if (hasReact && method === 'map') {
      walk(node.arguments[0], (child) => {
        if (child.type === 'JSXAttribute' && jsxName(child.name) === 'key') concept('lists', child);
      });
    }
  });

  return findings;
}
